import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .config import settings
from .engines import (
    AIEngineError,
    AiTier,
    OcrTier,
    detect_ai_capabilities,
    remove_background_image,
    run_ocr_pdf,
    summarize_pdf,
    translate_pdf,
    upscale_image_ai,
)
from .storage import JobArtifactRecord, JobStorageManager, sanitize_filename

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
    title="FormatFlow Phase 3 AI Microservice",
    version="0.3.0",
    description="FastAPI service for OCR, Background Removal, Image Upscaling, AI Summarization, and PDF Translation.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _job_payload(record: JobArtifactRecord, extra: dict | None = None) -> dict:
    payload = {
        "job_id": record.job_id,
        "filename": record.filename,
        "mime_type": record.mime_type,
        "size": record.size,
        "original_size": record.original_size,
        "expires_at": record.expires_at,
        "download_url": f"/api/v1/jobs/{record.job_id}/download",
        "delete_url": f"/api/v1/jobs/{record.job_id}",
    }
    if extra:
        payload.update(extra)
    return payload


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


@app.get("/api/v1/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "service": "formatflow-ai",
        "ttl_seconds": settings.ttl_seconds,
        "capabilities": detect_ai_capabilities(),
    }


@app.get("/api/v1/jobs/{job_id}/download")
def download_job_artifact(job_id: str) -> FileResponse:
    try:
        record = storage.get_artifact(job_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not record:
        raise HTTPException(status_code=404, detail="Job artifact not found or expired.")
    return FileResponse(path=record.output_path, filename=record.filename, media_type=record.mime_type)


@app.delete("/api/v1/jobs/{job_id}")
def delete_job_now(job_id: str) -> dict:
    try:
        deleted = storage.delete_job(job_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not deleted:
        raise HTTPException(status_code=404, detail="Job not found or already deleted.")
    return {"deleted": True, "job_id": job_id}


@app.post("/api/v1/ai/ocr-pdf")
async def ocr_pdf_endpoint(
    file: UploadFile = File(...),
    tier: OcrTier = Form("standard"),
    language: str = Form("eng"),
) -> dict:
    job_id, job_dir = storage.create_job_dir()
    try:
        input_path, orig_size = await _save_upload(file, job_dir, "scan.pdf")
        out_name = f"{input_path.stem}_searchable.pdf"
        out_path = job_dir / out_name
        _, text_preview, engine = run_ocr_pdf(input_path, out_path, tier=tier, language=language)
        record = storage.register_artifact(job_id, out_path, out_name, "application/pdf", orig_size)
        return _job_payload(record, {"engine": engine, "extracted_text": text_preview[:8000]})
    except HTTPException:
        storage.delete_job(job_id)
        raise
    except AIEngineError as exc:
        storage.delete_job(job_id)
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        storage.delete_job(job_id)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/v1/ai/remove-background")
async def remove_background_endpoint(file: UploadFile = File(...)) -> dict:
    job_id, job_dir = storage.create_job_dir()
    try:
        input_path, orig_size = await _save_upload(file, job_dir, "image.png")
        out_name = f"{input_path.stem}_nobg.png"
        out_path = job_dir / out_name
        _, engine = remove_background_image(input_path, out_path)
        record = storage.register_artifact(job_id, out_path, out_name, "image/png", orig_size)
        return _job_payload(record, {"engine": engine})
    except HTTPException:
        storage.delete_job(job_id)
        raise
    except Exception as exc:
        storage.delete_job(job_id)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/v1/ai/upscale-image")
async def upscale_image_endpoint(
    file: UploadFile = File(...),
    scale: int = Form(2),
    output_format: Literal["png", "jpg"] = Form("png"),
) -> dict:
    job_id, job_dir = storage.create_job_dir()
    try:
        input_path, orig_size = await _save_upload(file, job_dir, "image.png")
        ext = "jpg" if output_format == "jpg" else "png"
        mime = "image/jpeg" if ext == "jpg" else "image/png"
        out_name = f"{input_path.stem}_{scale}x.{ext}"
        out_path = job_dir / out_name
        _, engine, dims = upscale_image_ai(input_path, out_path, scale=scale)
        record = storage.register_artifact(job_id, out_path, out_name, mime, orig_size)
        return _job_payload(record, {"engine": engine, "width": dims[0], "height": dims[1]})
    except HTTPException:
        storage.delete_job(job_id)
        raise
    except Exception as exc:
        storage.delete_job(job_id)
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/api/v1/ai/summarize-pdf")
async def summarize_pdf_endpoint(
    file: UploadFile = File(...),
    tier: AiTier = Form("standard"),
) -> dict:
    job_id, job_dir = storage.create_job_dir()
    try:
        input_path, _ = await _save_upload(file, job_dir, "document.pdf")
        result = await summarize_pdf(input_path, tier=tier)
        return result
    except HTTPException:
        raise
    except AIEngineError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        storage.delete_job(job_id)


@app.post("/api/v1/ai/translate-pdf")
async def translate_pdf_endpoint(
    file: UploadFile = File(...),
    target_language: str = Form("Spanish"),
) -> dict:
    job_id, job_dir = storage.create_job_dir()
    try:
        input_path, orig_size = await _save_upload(file, job_dir, "document.pdf")
        safe_lang = sanitize_filename(target_language, "translated").lower()
        out_name = f"{input_path.stem}_{safe_lang}.pdf"
        out_path = job_dir / out_name
        _, preview, engine = await translate_pdf(input_path, out_path, target_language=target_language)
        record = storage.register_artifact(job_id, out_path, out_name, "application/pdf", orig_size)
        return _job_payload(record, {"engine": engine, "translated_preview": preview[:6000]})
    except HTTPException:
        storage.delete_job(job_id)
        raise
    except AIEngineError as exc:
        storage.delete_job(job_id)
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        storage.delete_job(job_id)
        raise HTTPException(status_code=500, detail=str(exc)) from exc
