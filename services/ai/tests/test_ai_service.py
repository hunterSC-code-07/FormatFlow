import io
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.config import settings
from app.engines import write_text_pdf
from app.main import app, storage


def _make_pdf_bytes(text: str, tmp_dir: Path) -> bytes:
    p = tmp_dir / "sample.pdf"
    write_text_pdf([text], p, title="Sample")
    return p.read_bytes()


def _make_png_bytes(width: int = 32, height: int = 24) -> bytes:
    im = Image.new("RGB", (width, height), color=(255, 255, 255))
    # Paint a colored center square to test background matte removal
    for y in range(6, height - 6):
        for x in range(6, width - 6):
            im.putpixel((x, y), (30, 80, 200))
    buf = io.BytesIO()
    im.save(buf, format="PNG")
    return buf.getvalue()


def test_ai_health_endpoint():
    with TestClient(app) as client:
        resp = client.get("/api/v1/health")
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "ok"
        assert body["service"] == "formatflow-ai"
        assert "capabilities" in body


def test_summarize_pdf_extractive_fallback(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(storage, "root_dir", tmp_path)
    monkeypatch.setattr(settings, "llm_api_key", "")

    pdf_bytes = _make_pdf_bytes(
        "FormatFlow processes PDFs and images locally in the browser. "
        "Phase two adds Dockerized workers for LibreOffice and Ghostscript. "
        "Phase three introduces OCR, background removal, upscaling, and AI summaries. "
        "Every temporary server artifact expires automatically after ninety minutes.",
        tmp_path,
    )

    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/ai/summarize-pdf",
            files={"file": ("brief.pdf", pdf_bytes, "application/pdf")},
            data={"tier": "standard"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["engine"] == "extractive-local"
        assert len(data["summary"]) > 20
        assert len(data["key_points"]) >= 1


def test_ocr_pdf_embedded_text_fallback(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(storage, "root_dir", tmp_path)
    pdf_bytes = _make_pdf_bytes("Invoice Total: $1,250.00 due net 30.", tmp_path)

    with patch("app.engines.shutil.which", return_value=None):
        with TestClient(app) as client:
            resp = client.post(
                "/api/v1/ai/ocr-pdf",
                files={"file": ("invoice.pdf", pdf_bytes, "application/pdf")},
                data={"tier": "standard", "language": "eng"},
            )
            assert resp.status_code == 200
            data = resp.json()
            assert "1,250.00" in data["extracted_text"]
            dl = client.get(data["download_url"])
            assert dl.status_code == 200
            assert dl.content.startswith(b"%PDF")
            assert client.delete(data["delete_url"]).status_code == 200


def test_translate_pdf_requires_key_or_uses_llm(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(storage, "root_dir", tmp_path)
    pdf_bytes = _make_pdf_bytes("Hello world. Welcome to FormatFlow.", tmp_path)

    monkeypatch.setattr(settings, "llm_api_key", "")
    with TestClient(app) as client:
        missing = client.post(
            "/api/v1/ai/translate-pdf",
            files={"file": ("hello.pdf", pdf_bytes, "application/pdf")},
            data={"target_language": "Spanish"},
        )
        assert missing.status_code == 422

    monkeypatch.setattr(settings, "llm_api_key", "test-key")
    with patch("app.engines._call_llm_chat", new=AsyncMock(return_value="Hola mundo. Bienvenido a FormatFlow.")):
        with TestClient(app) as client:
            ok = client.post(
                "/api/v1/ai/translate-pdf",
                files={"file": ("hello.pdf", pdf_bytes, "application/pdf")},
                data={"target_language": "Spanish"},
            )
            assert ok.status_code == 200
            data = ok.json()
            assert "Hola mundo" in data["translated_preview"]
            assert data["filename"].endswith("_spanish.pdf")
            assert client.get(data["download_url"]).status_code == 200


def test_remove_background_and_upscale_real_images(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(storage, "root_dir", tmp_path)
    png_bytes = _make_png_bytes(32, 24)

    with TestClient(app) as client:
        bg = client.post(
            "/api/v1/ai/remove-background",
            files={"file": ("card.png", png_bytes, "image/png")},
        )
        assert bg.status_code == 200
        bg_data = bg.json()
        assert bg_data["filename"] == "card_nobg.png"
        bg_dl = client.get(bg_data["download_url"])
        assert bg_dl.status_code == 200
        out_im = Image.open(io.BytesIO(bg_dl.content))
        assert out_im.mode == "RGBA"
        # Corner white background pixel should become transparent
        assert out_im.getpixel((0, 0))[3] == 0

        up = client.post(
            "/api/v1/ai/upscale-image",
            files={"file": ("card.png", png_bytes, "image/png")},
            data={"scale": "4", "output_format": "png"},
        )
        assert up.status_code == 200
        up_data = up.json()
        assert up_data["width"] == 128
        assert up_data["height"] == 96
        up_dl = client.get(up_data["download_url"])
        assert up_dl.status_code == 200

        # Already-transparent PNG must preserve alpha without erasing dark center pixels
        trans_im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        for y in range(4, 12):
            for x in range(4, 12):
                trans_im.putpixel((x, y), (10, 10, 10, 255))
        t_buf = io.BytesIO()
        trans_im.save(t_buf, format="PNG")
        bg2 = client.post(
            "/api/v1/ai/remove-background",
            files={"file": ("logo.png", t_buf.getvalue(), "image/png")},
        )
        assert bg2.status_code == 200
        assert bg2.json()["engine"] == "already-transparent"
        out_trans = Image.open(io.BytesIO(client.get(bg2.json()["download_url"]).content))
        assert out_trans.getpixel((8, 8))[3] == 255
