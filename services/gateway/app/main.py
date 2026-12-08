import base64
import hashlib
import secrets
import sqlite3
from typing import Literal
from urllib.parse import urlencode

import httpx
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from .config import settings
from .rate_limit import SlidingWindowLimiter
from .store import EnterpriseStore

store = EnterpriseStore(settings.data_dir / "enterprise.db")
limiter = SlidingWindowLimiter(window_seconds=60)

app = FastAPI(
    title="FormatFlow Developer & Enterprise Gateway",
    version="0.4.0",
    description="Public Developer REST API (/v1/*), API key management, Team presets, and OIDC SSO configuration.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class CreateApiKeyRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    scopes: list[str] = Field(default_factory=lambda: ["pdf:write", "image:write", "ai:read"])
    rate_limit_rpm: int = Field(default=settings.default_rate_limit_rpm, ge=1, le=5000)


class TeamMemberCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=120)
    role: Literal["owner", "admin", "member", "viewer"] = "member"


class TeamRoleUpdateRequest(BaseModel):
    role: Literal["owner", "admin", "member", "viewer"]


class CorporatePresetsPayload(BaseModel):
    watermark_text: str = "CONFIDENTIAL"
    watermark_color: str = "#3b82f6"
    watermark_opacity: float = Field(default=0.25, ge=0.05, le=1.0)
    standard_resize_width: int = Field(default=1600, ge=64, le=8000)
    page_number_format: Literal["number", "page-of-total"] = "page-of-total"
    page_number_position: Literal[
        "bottom-center", "bottom-left", "bottom-right", "top-center"
    ] = "bottom-center"
    processing_region: Literal["local-only", "us-east", "eu-frankfurt", "ap-singapore"] = (
        "local-only"
    )


class SsoConfigPayload(BaseModel):
    enabled: bool = False
    provider_name: str = "Okta / Azure AD / Google OIDC"
    issuer_url: str = ""
    client_id: str = ""
    allowed_domain: str = ""
    enforce_sso: bool = False


class SsoAuthorizeRequest(BaseModel):
    redirect_uri: str = "http://localhost:5173/enterprise"


def require_api_key(
    x_api_key: str | None = Header(default=None),
    authorization: str | None = Header(default=None),
) -> dict:
    raw = x_api_key
    if not raw and authorization and authorization.lower().startswith("bearer "):
        raw = authorization[7:].strip()

    key_record = store.verify_api_key(raw or "")
    if not key_record:
        raise HTTPException(
            status_code=401,
            detail="Missing or invalid FormatFlow API key. Pass X-API-Key or Authorization: Bearer <key>.",
        )

    allowed, remaining = limiter.check_and_record(key_record["id"], key_record["rate_limit_rpm"])
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail=f"Rate limit exceeded ({key_record['rate_limit_rpm']} requests/minute).",
        )

    store.increment_key_usage(key_record["id"])
    return {**key_record, "rate_limit_remaining": remaining}


@app.get("/api/v1/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "service": "formatflow-gateway",
        "worker_url": settings.worker_url,
        "ai_url": settings.ai_url,
        "region": store.get_presets().get("processing_region", "local-only"),
    }


# ---- API Key Management ----
@app.get("/api/v1/keys")
def list_keys() -> dict:
    return {"keys": store.list_api_keys()}


@app.post("/api/v1/keys")
def create_key(payload: CreateApiKeyRequest) -> dict:
    return store.create_api_key(payload.name, payload.scopes, payload.rate_limit_rpm)


@app.delete("/api/v1/keys/{key_id}")
def revoke_key(key_id: str) -> dict:
    if not store.revoke_api_key(key_id):
        raise HTTPException(status_code=404, detail="API key not found.")
    return {"revoked": True, "key_id": key_id}


# ---- Enterprise Team, Presets & SSO ----
@app.get("/api/v1/enterprise/team")
def get_team() -> dict:
    return {"members": store.list_team()}


@app.post("/api/v1/enterprise/team")
def invite_team_member(payload: TeamMemberCreateRequest) -> dict:
    if "@" not in payload.email:
        raise HTTPException(status_code=400, detail="Valid email address is required.")
    try:
        return store.add_team_member(payload.name, payload.email, payload.role)
    except sqlite3.IntegrityError as exc:
        raise HTTPException(status_code=409, detail="A member with that email already exists.") from exc


@app.patch("/api/v1/enterprise/team/{member_id}")
def update_member_role(member_id: str, payload: TeamRoleUpdateRequest) -> dict:
    if not store.update_team_role(member_id, payload.role):
        raise HTTPException(status_code=404, detail="Team member not found.")
    return {"updated": True, "id": member_id, "role": payload.role}


@app.delete("/api/v1/enterprise/team/{member_id}")
def delete_member(member_id: str) -> dict:
    if not store.remove_team_member(member_id):
        raise HTTPException(status_code=404, detail="Team member not found.")
    return {"deleted": True, "id": member_id}


@app.get("/api/v1/enterprise/presets")
def get_corporate_presets() -> dict:
    return store.get_presets()


@app.put("/api/v1/enterprise/presets")
def update_corporate_presets(payload: CorporatePresetsPayload) -> dict:
    return store.save_presets(payload.model_dump())


@app.get("/api/v1/enterprise/sso")
def get_sso_config() -> dict:
    return store.get_sso()


@app.put("/api/v1/enterprise/sso")
def update_sso_config(payload: SsoConfigPayload) -> dict:
    return store.save_sso(payload.model_dump())


@app.post("/api/v1/enterprise/sso/authorize-url")
def build_sso_authorize_url(payload: SsoAuthorizeRequest) -> dict:
    sso = store.get_sso()
    if not sso.get("enabled") or not sso.get("issuer_url") or not sso.get("client_id"):
        raise HTTPException(
            status_code=400,
            detail="Enable SSO and configure OIDC Issuer URL + Client ID first.",
        )

    state = secrets.token_urlsafe(16)
    verifier = secrets.token_urlsafe(32)
    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest())
        .rstrip(b"=")
        .decode("ascii")
    )
    base = str(sso["issuer_url"]).rstrip("/")
    query = urlencode(
        {
            "client_id": sso["client_id"],
            "response_type": "code",
            "scope": "openid profile email",
            "redirect_uri": payload.redirect_uri,
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
        }
    )
    return {
        "authorize_url": f"{base}/oauth2/v1/authorize?{query}",
        "state": state,
        "code_challenge_method": "S256",
    }


# ---- Public Developer API (/v1/*) ----
@app.get("/v1/tools")
def public_list_tools(key_ctx: dict = Depends(require_api_key)) -> dict:
    return {
        "api_version": "v1",
        "key_id": key_ctx["id"],
        "rate_limit_remaining": key_ctx["rate_limit_remaining"],
        "region": store.get_presets().get("processing_region", "local-only"),
        "endpoints": [
            {"method": "POST", "path": "/v1/pdf/compress", "backend": "worker"},
            {"method": "POST", "path": "/v1/convert/office-to-pdf", "backend": "worker"},
            {"method": "POST", "path": "/v1/convert/html-to-pdf", "backend": "worker"},
            {"method": "POST", "path": "/v1/ai/ocr-pdf", "backend": "ai"},
            {"method": "POST", "path": "/v1/ai/summarize-pdf", "backend": "ai"},
        ],
    }


async def _proxy_multipart(
    target_base: str,
    target_path: str,
    backend_name: str,
    upload: UploadFile,
    data: dict[str, str],
) -> dict:
    raw = await upload.read()
    files = {"file": (upload.filename or "upload.bin", raw, upload.content_type or "application/octet-stream")}
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(f"{target_base.rstrip('/')}{target_path}", files=files, data=data)
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Upstream {backend_name} service unreachable: {exc}",
        ) from exc

    if resp.status_code >= 400:
        raise HTTPException(status_code=resp.status_code, detail=resp.text)

    body = resp.json()
    if "job_id" in body:
        body["gateway_download_url"] = f"/v1/jobs/{backend_name}/{body['job_id']}/download"
        body["gateway_delete_url"] = f"/v1/jobs/{backend_name}/{body['job_id']}"
    return body


@app.post("/v1/pdf/compress")
async def public_compress_pdf(
    file: UploadFile = File(...),
    level: str = Form("high"),
    _key: dict = Depends(require_api_key),
) -> dict:
    return await _proxy_multipart(settings.worker_url, "/api/v1/pdf/compress", "worker", file, {"level": level})


@app.post("/v1/convert/office-to-pdf")
async def public_office_to_pdf(
    file: UploadFile = File(...),
    _key: dict = Depends(require_api_key),
) -> dict:
    return await _proxy_multipart(settings.worker_url, "/api/v1/convert/office-to-pdf", "worker", file, {})


@app.post("/v1/convert/html-to-pdf")
async def public_html_to_pdf(
    payload: dict,
    _key: dict = Depends(require_api_key),
) -> dict:
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(f"{settings.worker_url.rstrip('/')}/api/v1/convert/html-to-pdf", json=payload)
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Upstream worker unreachable: {exc}") from exc
    if resp.status_code >= 400:
        raise HTTPException(status_code=resp.status_code, detail=resp.text)
    body = resp.json()
    if "job_id" in body:
        body["gateway_download_url"] = f"/v1/jobs/worker/{body['job_id']}/download"
        body["gateway_delete_url"] = f"/v1/jobs/worker/{body['job_id']}"
    return body


@app.post("/v1/ai/ocr-pdf")
async def public_ocr_pdf(
    file: UploadFile = File(...),
    tier: str = Form("standard"),
    language: str = Form("eng"),
    _key: dict = Depends(require_api_key),
) -> dict:
    return await _proxy_multipart(
        settings.ai_url, "/api/v1/ai/ocr-pdf", "ai", file, {"tier": tier, "language": language}
    )


@app.post("/v1/ai/summarize-pdf")
async def public_summarize_pdf(
    file: UploadFile = File(...),
    tier: str = Form("standard"),
    _key: dict = Depends(require_api_key),
) -> dict:
    return await _proxy_multipart(settings.ai_url, "/api/v1/ai/summarize-pdf", "ai", file, {"tier": tier})


@app.get("/v1/jobs/{backend}/{job_id}/download")
async def public_download_job(
    backend: Literal["worker", "ai"],
    job_id: str,
    _key: dict = Depends(require_api_key),
) -> Response:
    base = settings.worker_url if backend == "worker" else settings.ai_url
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.get(f"{base.rstrip('/')}/api/v1/jobs/{job_id}/download")
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Upstream {backend} unreachable: {exc}") from exc
    if resp.status_code >= 400:
        raise HTTPException(status_code=resp.status_code, detail=resp.text)
    return Response(
        content=resp.content,
        media_type=resp.headers.get("content-type", "application/octet-stream"),
    )


@app.delete("/v1/jobs/{backend}/{job_id}")
async def public_delete_job(
    backend: Literal["worker", "ai"],
    job_id: str,
    _key: dict = Depends(require_api_key),
) -> dict:
    base = settings.worker_url if backend == "worker" else settings.ai_url
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.delete(f"{base.rstrip('/')}/api/v1/jobs/{job_id}")
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Upstream {backend} unreachable: {exc}") from exc
    if resp.status_code >= 400:
        raise HTTPException(status_code=resp.status_code, detail=resp.text)
    return resp.json()
