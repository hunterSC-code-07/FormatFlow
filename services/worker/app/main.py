import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

from .cli_wrappers import (
    CompressionLevel,
    ExoticTargetFormat,
    ViewportPreset,
    WorkerBinaryMissingError,
    WorkerCommandError,
    compress_pdf_gs,
    convert_exotic_image,
    convert_pdf_to_pdfa_gs,
    detect_capabilities,
    office_to_pdf_libreoffice,
    protect_pdf_qpdf,
    render_html_playwright,
    repair_pdf_cli,
    unlock_pdf_qpdf,
)
from .config import settings
from .security import sanitize_filename, validate_public_url
from .storage import JobArtifactRecord, JobStorageManager

storage = JobStorageManager(root_dir=settings.temp_dir, ttl_seconds=settings.ttl_seconds)


async def _cleanup_loop() -> None:
    while True:
        await asyncio.sleep(settings.cleanup_interval_seconds)
        storage.purge_expired_jobs()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    storage.purge_expired_jobs()
    task = asyncio.create_task(_cleanup_loop())
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="FormatFlow Phase 2 Worker API",
    version="0.2.0",
    description="Dockerized CLI Worker wrapping LibreOffice, Ghostscript, QPDF, MuPDF, ImageMagick/libvips, and Playwright.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class JobResponse(BaseModel):
    job_id: str
    filename: str
    mime_type: str
    size: int
    original_size: int | None = None
    expires_at: float
    download_url: str
    delete_url: str


class HtmlRenderRequest(BaseModel):
    url: str
    viewport: ViewportPreset = "desktop"
    full_page: bool = True
    pdf_format: Literal["A4", "Letter"] = "A4"
    image_format: Literal["png", "jpeg"] = "png"


def _to_job_response(record: JobArtifactRecord) -> JobResponse:
    return JobResponse(
        job_id=record.job_id,
        filename=record.filename,
        mime_type=record.mime_type,
        size=record.size,
        original_size=record.original_size,
        expires_at=record.expires_at,
        download_url=f"/api/v1/jobs/{record.job_id}/download",
        delete_url=f"/api/v1/jobs/{record.job_id}",
    )


async def _save_upload(upload: UploadFile, job_dir: Path, fallback_name: str) -> tuple[Path, int]:
    safe_name = sanitize_filename(upload.filename or fallback_name, fallback_name)
    raw = await upload.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds {settings.max_upload_mb} MB upload limit.",
        )
    dest = job_dir / safe_name
    dest.write_bytes(raw)
    return dest, len(raw)


def _handle_worker_exception(exc: Exception) -> HTTPException:
    if isinstance(exc, WorkerBinaryMissingError):
        return HTTPException(status_code=503, detail=str(exc))
    if isinstance(exc, WorkerCommandError):
        return HTTPException(status_code=422, detail=str(exc))
    if isinstance(exc, ValueError):
        return HTTPException(status_code=400, detail=str(exc))
    return HTTPException(status_code=500, detail=str(exc))


@app.get("/api/v1/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "service": "formatflow-worker",
        "ttl_seconds": settings.ttl_seconds,
        "max_upload_mb": settings.max_upload_mb,
        "capabilities": detect_capabilities(),
    }


@app.get("/api/v1/jobs/{job_id}/download")
def download_job_artifact(job_id: str) -> FileResponse:
    try:
        record = storage.get_artifact(job_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not record:
        raise HTTPException(status_code=404, detail="Job artifact not found or expired.")

    return FileResponse(
        path=record.output_path,
        filename=record.filename,
        media_type=record.mime_type,
    )


@app.delete("/api/v1/jobs/{job_id}")
def delete_job_now(job_id: str) -> dict:
    try:
        deleted = storage.delete_job(job_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not deleted:
        raise HTTPException(status_code=404, detail="Job not found or already deleted.")
    return {"deleted": True, "job_id": job_id}


@app.post("/api/v1/pdf/compress", response_model=JobResponse)
async def compress_pdf_endpoint(
    file: UploadFile = File(...),
    level: CompressionLevel = Form("high"),
) -> JobResponse:
    job_id, job_dir = storage.create_job_dir()
    try:
        input_path, orig_size = await _save_upload(file, job_dir, "document.pdf")
        out_name = f"{input_path.stem}_compressed.pdf"
        out_path = job_dir / out_name
        compress_pdf_gs(input_path, out_path, level=level)
        record = storage.register_artifact(job_id, out_path, out_name, "application/pdf", orig_size)
        return _to_job_response(record)
    except HTTPException:
        storage.delete_job(job_id)
        raise
    except Exception as exc:
        storage.delete_job(job_id)
        raise _handle_worker_exception(exc) from exc


@app.post("/api/v1/pdf/repair", response_model=JobResponse)
async def repair_pdf_endpoint(file: UploadFile = File(...)) -> JobResponse:
    job_id, job_dir = storage.create_job_dir()
    try:
        input_path, orig_size = await _save_upload(file, job_dir, "damaged.pdf")
        out_name = f"{input_path.stem}_repaired.pdf"
        out_path = job_dir / out_name
        repair_pdf_cli(input_path, out_path)
        record = storage.register_artifact(job_id, out_path, out_name, "application/pdf", orig_size)
        return _to_job_response(record)
    except HTTPException:
        storage.delete_job(job_id)
        raise
    except Exception as exc:
        storage.delete_job(job_id)
        raise _handle_worker_exception(exc) from exc


@app.post("/api/v1/pdf/pdfa", response_model=JobResponse)
async def pdf_to_pdfa_endpoint(file: UploadFile = File(...)) -> JobResponse:
    job_id, job_dir = storage.create_job_dir()
    try:
        input_path, orig_size = await _save_upload(file, job_dir, "archive.pdf")
        out_name = f"{input_path.stem}_pdfa.pdf"
        out_path = job_dir / out_name
        convert_pdf_to_pdfa_gs(input_path, out_path)
        record = storage.register_artifact(job_id, out_path, out_name, "application/pdf", orig_size)
        return _to_job_response(record)
    except HTTPException:
        storage.delete_job(job_id)
        raise
    except Exception as exc:
        storage.delete_job(job_id)
        raise _handle_worker_exception(exc) from exc


@app.post("/api/v1/pdf/unlock", response_model=JobResponse)
async def unlock_pdf_endpoint(
    file: UploadFile = File(...),
    password: str = Form(""),
) -> JobResponse:
    job_id, job_dir = storage.create_job_dir()
    try:
        input_path, orig_size = await _save_upload(file, job_dir, "locked.pdf")
        out_name = f"{input_path.stem}_unlocked.pdf"
        out_path = job_dir / out_name
        unlock_pdf_qpdf(input_path, out_path, password=password)
        record = storage.register_artifact(job_id, out_path, out_name, "application/pdf", orig_size)
        return _to_job_response(record)
    except HTTPException:
        storage.delete_job(job_id)
        raise
    except Exception as exc:
        storage.delete_job(job_id)
        raise _handle_worker_exception(exc) from exc


@app.post("/api/v1/pdf/protect", response_model=JobResponse)
async def protect_pdf_endpoint(
    file: UploadFile = File(...),
    password: str = Form(...),
    owner_password: str = Form(""),
) -> JobResponse:
    job_id, job_dir = storage.create_job_dir()
    try:
        input_path, orig_size = await _save_upload(file, job_dir, "document.pdf")
        out_name = f"{input_path.stem}_protected.pdf"
        out_path = job_dir / out_name
        protect_pdf_qpdf(
            input_path,
            out_path,
            user_password=password,
            owner_password=owner_password or None,
        )
        record = storage.register_artifact(job_id, out_path, out_name, "application/pdf", orig_size)
        return _to_job_response(record)
    except HTTPException:
        storage.delete_job(job_id)
        raise
    except Exception as exc:
        storage.delete_job(job_id)
        raise _handle_worker_exception(exc) from exc


@app.post("/api/v1/convert/office-to-pdf", response_model=JobResponse)
async def office_to_pdf_endpoint(file: UploadFile = File(...)) -> JobResponse:
    job_id, job_dir = storage.create_job_dir()
    try:
        input_path, orig_size = await _save_upload(file, job_dir, "document.docx")
        allowed = {".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx", ".odt", ".ods", ".odp"}
        if input_path.suffix.lower() not in allowed:
            raise ValueError(
                f"Unsupported Office extension '{input_path.suffix}'. Allowed: {', '.join(sorted(allowed))}"
            )
        out_path = office_to_pdf_libreoffice(input_path, job_dir)
        record = storage.register_artifact(
            job_id, out_path, out_path.name, "application/pdf", orig_size
        )
        return _to_job_response(record)
    except HTTPException:
        storage.delete_job(job_id)
        raise
    except Exception as exc:
        storage.delete_job(job_id)
        raise _handle_worker_exception(exc) from exc


@app.post("/api/v1/convert/html-to-pdf", response_model=JobResponse)
async def html_to_pdf_endpoint(payload: HtmlRenderRequest) -> JobResponse:
    job_id, job_dir = storage.create_job_dir()
    try:
        safe_url = validate_public_url(payload.url)
        out_name = "webpage.pdf"
        out_path = job_dir / out_name
        await render_html_playwright(
            safe_url,
            out_path,
            mode="pdf",
            viewport=payload.viewport,
            pdf_format=payload.pdf_format,
        )
        record = storage.register_artifact(job_id, out_path, out_name, "application/pdf", None)
        return _to_job_response(record)
    except Exception as exc:
        storage.delete_job(job_id)
        raise _handle_worker_exception(exc) from exc


@app.post("/api/v1/convert/html-to-image", response_model=JobResponse)
async def html_to_image_endpoint(payload: HtmlRenderRequest) -> JobResponse:
    job_id, job_dir = storage.create_job_dir()
    try:
        safe_url = validate_public_url(payload.url)
        ext = "jpg" if payload.image_format == "jpeg" else "png"
        mime = "image/jpeg" if payload.image_format == "jpeg" else "image/png"
        out_name = f"webpage.{ext}"
        out_path = job_dir / out_name
        await render_html_playwright(
            safe_url,
            out_path,
            mode=payload.image_format,
            viewport=payload.viewport,
            full_page=payload.full_page,
        )
        record = storage.register_artifact(job_id, out_path, out_name, mime, None)
        return _to_job_response(record)
    except Exception as exc:
        storage.delete_job(job_id)
        raise _handle_worker_exception(exc) from exc


@app.post("/api/v1/image/convert-exotic", response_model=JobResponse)
async def convert_exotic_image_endpoint(
    file: UploadFile = File(...),
    target_format: ExoticTargetFormat = Form("jpg"),
    quality: int = Form(90),
) -> JobResponse:
    job_id, job_dir = storage.create_job_dir()
    try:
        input_path, orig_size = await _save_upload(file, job_dir, "image.heic")
        mime_map = {
            "jpg": "image/jpeg",
            "png": "image/png",
            "webp": "image/webp",
        }
        out_name = f"{input_path.stem}_converted.{target_format}"
        out_path = job_dir / out_name
        convert_exotic_image(input_path, out_path, target_format=target_format, quality=quality)
        record = storage.register_artifact(
            job_id, out_path, out_name, mime_map[target_format], orig_size
        )
        return _to_job_response(record)
    except HTTPException:
        storage.delete_job(job_id)
        raise
    except Exception as exc:
        storage.delete_job(job_id)
        raise _handle_worker_exception(exc) from exc
