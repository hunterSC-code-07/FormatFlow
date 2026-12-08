from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.main import app, limiter, store
from app.store import EnterpriseStore


@pytest.fixture()
def isolated_store(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    fresh = EnterpriseStore(tmp_path / "test_enterprise.db")
    monkeypatch.setattr("app.main.store", fresh)
    limiter._hits.clear()
    return fresh


def test_gateway_health(isolated_store: EnterpriseStore):
    with TestClient(app) as client:
        resp = client.get("/api/v1/health")
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "ok"
        assert body["service"] == "formatflow-gateway"


def test_api_key_lifecycle_auth_and_rate_limiting(isolated_store: EnterpriseStore):
    with TestClient(app) as client:
        # Unauthenticated request rejected
        assert client.get("/v1/tools").status_code == 401

        created = client.post(
            "/api/v1/keys",
            json={"name": "CI Pipeline", "scopes": ["pdf:write"], "rate_limit_rpm": 2},
        )
        assert created.status_code == 200
        key_data = created.json()
        raw_key = key_data["api_key"]
        assert raw_key.startswith("ff_live_")

        # First 2 requests succeed, 3rd triggers 429 rate limit
        r1 = client.get("/v1/tools", headers={"X-API-Key": raw_key})
        assert r1.status_code == 200
        assert r1.json()["rate_limit_remaining"] == 1

        r2 = client.get("/v1/tools", headers={"Authorization": f"Bearer {raw_key}"})
        assert r2.status_code == 200
        assert r2.json()["rate_limit_remaining"] == 0

        r3 = client.get("/v1/tools", headers={"X-API-Key": raw_key})
        assert r3.status_code == 429

        # Revoked key is rejected
        rev = client.delete(f"/api/v1/keys/{key_data['id']}")
        assert rev.status_code == 200
        assert client.get("/v1/tools", headers={"X-API-Key": raw_key}).status_code == 401


def test_enterprise_team_presets_and_sso_pkce(isolated_store: EnterpriseStore):
    with TestClient(app) as client:
        invite = client.post(
            "/api/v1/enterprise/team",
            json={"name": "Priya Patel", "email": "priya@acme.com", "role": "admin"},
        )
        assert invite.status_code == 200
        member_id = invite.json()["id"]

        # Duplicate email rejected
        dup = client.post(
            "/api/v1/enterprise/team",
            json={"name": "Priya 2", "email": "priya@acme.com", "role": "viewer"},
        )
        assert dup.status_code == 409

        assert (
            client.patch(f"/api/v1/enterprise/team/{member_id}", json={"role": "member"}).status_code
            == 200
        )
        assert client.delete(f"/api/v1/enterprise/team/{member_id}").status_code == 200

        # Presets update
        presets = client.put(
            "/api/v1/enterprise/presets",
            json={
                "watermark_text": "ACME INTERNAL",
                "watermark_color": "#ef4444",
                "watermark_opacity": 0.3,
                "standard_resize_width": 1280,
                "page_number_format": "number",
                "page_number_position": "bottom-right",
                "processing_region": "eu-frankfurt",
            },
        )
        assert presets.status_code == 200
        assert presets.json()["processing_region"] == "eu-frankfurt"

        # SSO PKCE auth URL
        sso_put = client.put(
            "/api/v1/enterprise/sso",
            json={
                "enabled": True,
                "provider_name": "Okta",
                "issuer_url": "https://acme.okta.com",
                "client_id": "okta_client_123",
                "allowed_domain": "acme.com",
                "enforce_sso": True,
            },
        )
        assert sso_put.status_code == 200

        auth_url = client.post(
            "/api/v1/enterprise/sso/authorize-url",
            json={"redirect_uri": "http://localhost:5173/enterprise"},
        )
        assert auth_url.status_code == 200
        payload = auth_url.json()
        assert payload["code_challenge_method"] == "S256"
        assert "https://acme.okta.com/oauth2/v1/authorize?" in payload["authorize_url"]


def test_public_v1_proxy_to_worker(isolated_store: EnterpriseStore):
    with TestClient(app) as client:
        key = client.post("/api/v1/keys", json={"name": "Proxy Test"}).json()["api_key"]

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "job_id": "abc123def456",
            "filename": "doc_compressed.pdf",
            "mime_type": "application/pdf",
            "size": 120,
            "download_url": "/api/v1/jobs/abc123def456/download",
            "delete_url": "/api/v1/jobs/abc123def456",
        }
        mock_client = AsyncMock()
        mock_client.__aenter__.return_value = mock_client
        mock_client.post.return_value = mock_resp

        with patch("app.main.httpx.AsyncClient", return_value=mock_client):
            res = client.post(
                "/v1/pdf/compress",
                headers={"X-API-Key": key},
                files={"file": ("doc.pdf", b"%PDF-1.4", "application/pdf")},
                data={"level": "high"},
            )
            assert res.status_code == 200
            data = res.json()
            assert data["gateway_download_url"] == "/v1/jobs/worker/abc123def456/download"
