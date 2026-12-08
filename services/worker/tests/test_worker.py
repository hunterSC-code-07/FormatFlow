import time
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.cli_wrappers import WorkerBinaryMissingError
from app.main import app, storage
from app.security import sanitize_filename, validate_public_url
from app.storage import JobStorageManager


def test_sanitize_filename_blocks_traversal():
    assert sanitize_filename("../../etc/passwd") == "passwd"
    assert sanitize_filename("my report (final).pdf") == "my_report_final_.pdf"
    assert sanitize_filename("...") == "upload.bin"


def test_validate_public_url_rejects_ssrf_targets():
    for bad in [
        "file:///etc/passwd",
        "http://localhost:8000/admin",
        "http://127.0.0.1/secret",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/internal",
        "http://service.internal/api",
        "http://printer.local/",
    ]:
        with pytest.raises(ValueError):
            validate_public_url(bad)


def test_storage_ttl_purge_and_instant_delete(tmp_path: Path):
    mgr = JobStorageManager(root_dir=tmp_path, ttl_seconds=60)
    job_id, job_dir = mgr.create_job_dir()
    out_file = job_dir / "result.pdf"
    out_file.write_bytes(b"%PDF-1.4 sample")

    base_time = 1_000_000.0
    mgr.register_artifact(job_id, out_file, "result.pdf", "application/pdf", 100, now=base_time)

    # Not expired yet at +30s
    assert mgr.purge_expired_jobs(now=base_time + 30) == 0
    assert job_dir.exists()

    # Expired at +61s
    assert mgr.purge_expired_jobs(now=base_time + 61) == 1
    assert not job_dir.exists()

    # Instant delete works and invalid job IDs are rejected
    job2, dir2 = mgr.create_job_dir()
    assert mgr.delete_job(job2) is True
    assert not dir2.exists()
    assert mgr.delete_job(job2) is False

    with pytest.raises(ValueError):
        mgr.delete_job("../escape")


def test_health_endpoint_returns_capabilities():
    with TestClient(app) as client:
        resp = client.get("/api/v1/health")
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "ok"
        assert "capabilities" in body
        for key in ["libreoffice", "ghostscript", "qpdf", "mupdf", "libvips", "imagemagick", "playwright"]:
            assert key in body["capabilities"]


def test_compress_pdf_download_and_instant_delete(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(storage, "root_dir", tmp_path)

    def fake_compress(_in_path: Path, out_path: Path, level: str = "high") -> Path:
        out_path.write_bytes(b"%PDF-1.4 compressed-" + level.encode())
        return out_path

    with patch("app.main.compress_pdf_gs", side_effect=fake_compress):
        with TestClient(app) as client:
            resp = client.post(
                "/api/v1/pdf/compress",
                files={"file": ("sample.pdf", b"%PDF-1.4 raw-content-bytes", "application/pdf")},
                data={"level": "extreme"},
            )
            assert resp.status_code == 200
            data = resp.json()
            assert data["filename"] == "sample_compressed.pdf"

            dl = client.get(data["download_url"])
            assert dl.status_code == 200
            assert dl.content == b"%PDF-1.4 compressed-extreme"

            deleted = client.delete(data["delete_url"])
            assert deleted.status_code == 200
            assert deleted.json()["deleted"] is True

            after_dl = client.get(data["download_url"])
            assert after_dl.status_code == 404


def test_office_to_pdf_validation_and_missing_binary(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(storage, "root_dir", tmp_path)

    with TestClient(app) as client:
        bad_ext = client.post(
            "/api/v1/convert/office-to-pdf",
            files={"file": ("script.exe", b"MZ", "application/octet-stream")},
        )
        assert bad_ext.status_code == 400

    with patch("app.main.office_to_pdf_libreoffice", side_effect=WorkerBinaryMissingError("No soffice")):
        with TestClient(app) as client:
            resp = client.post(
                "/api/v1/convert/office-to-pdf",
                files={"file": ("proposal.docx", b"PK\x03\x04", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
            )
            assert resp.status_code == 503
            assert "No soffice" in resp.json()["detail"]


def test_html_to_pdf_ssrf_and_render(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(storage, "root_dir", tmp_path)

    with TestClient(app) as client:
        blocked = client.post(
            "/api/v1/convert/html-to-pdf",
            json={"url": "http://127.0.0.1:8000/api/v1/health"},
        )
        assert blocked.status_code == 400

    async def fake_render(url: str, out_path: Path, **_kwargs) -> Path:
        out_path.write_bytes(b"%PDF-1.4 rendered:" + url.encode())
        return out_path

    with (
        patch("app.main.validate_public_url", return_value="https://example.com"),
        patch("app.main.render_html_playwright", new=AsyncMock(side_effect=fake_render)),
    ):
        with TestClient(app) as client:
            ok = client.post(
                "/api/v1/convert/html-to-pdf",
                json={"url": "https://example.com", "viewport": "desktop", "pdf_format": "A4"},
            )
            assert ok.status_code == 200
            data = ok.json()
            assert data["filename"] == "webpage.pdf"
            dl = client.get(data["download_url"])
            assert b"https://example.com" in dl.content


def test_exotic_image_conversion(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(storage, "root_dir", tmp_path)

    def fake_exotic(_in_path: Path, out_path: Path, **_kwargs) -> Path:
        out_path.write_bytes(b"\xff\xd8\xff\xe0fake-jpg")
        return out_path

    with patch("app.main.convert_exotic_image", side_effect=fake_exotic):
        with TestClient(app) as client:
            resp = client.post(
                "/api/v1/image/convert-exotic",
                files={"file": ("photo.heic", b"ftypheic", "image/heic")},
                data={"target_format": "jpg", "quality": "90"},
            )
            assert resp.status_code == 200
            data = resp.json()
            assert data["filename"] == "photo_converted.jpg"
            assert data["mime_type"] == "image/jpeg"
