import json
import re
import shutil
import time
import uuid
from dataclasses import dataclass
from pathlib import Path

_JOB_ID_RE = re.compile(r"^[a-f0-9]{12,32}$")
_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def sanitize_filename(filename: str, fallback: str = "upload.bin") -> str:
    base = Path(filename or fallback).name
    cleaned = _SAFE_NAME_RE.sub("_", base).strip("._")
    return cleaned or fallback


@dataclass
class JobArtifactRecord:
    job_id: str
    filename: str
    mime_type: str
    output_path: Path
    size: int
    original_size: int | None
    created_at: float
    expires_at: float


class JobStorageManager:
    """Manages temporary AI job directories with TTL auto-purge and instant deletion."""

    def __init__(self, root_dir: Path, ttl_seconds: int = 5400) -> None:
        self.root_dir = Path(root_dir)
        self.ttl_seconds = ttl_seconds
        self.root_dir.mkdir(parents=True, exist_ok=True)

    def _validate_job_id(self, job_id: str) -> str:
        if not _JOB_ID_RE.match(job_id):
            raise ValueError("Invalid job identifier.")
        return job_id

    def create_job_dir(self) -> tuple[str, Path]:
        job_id = uuid.uuid4().hex
        job_dir = self.root_dir / job_id
        job_dir.mkdir(parents=True, exist_ok=True)
        return job_id, job_dir

    def register_artifact(
        self,
        job_id: str,
        output_path: Path,
        filename: str,
        mime_type: str,
        original_size: int | None = None,
        now: float | None = None,
    ) -> JobArtifactRecord:
        self._validate_job_id(job_id)
        ts = now if now is not None else time.time()
        expires_at = ts + self.ttl_seconds
        size = output_path.stat().st_size

        meta_path = self.root_dir / job_id / "meta.json"
        meta_path.write_text(
            json.dumps(
                {
                    "job_id": job_id,
                    "filename": filename,
                    "mime_type": mime_type,
                    "output_filename": output_path.name,
                    "size": size,
                    "original_size": original_size,
                    "created_at": ts,
                    "expires_at": expires_at,
                }
            ),
            encoding="utf-8",
        )

        return JobArtifactRecord(
            job_id=job_id,
            filename=filename,
            mime_type=mime_type,
            output_path=output_path,
            size=size,
            original_size=original_size,
            created_at=ts,
            expires_at=expires_at,
        )

    def get_artifact(self, job_id: str) -> JobArtifactRecord | None:
        self._validate_job_id(job_id)
        job_dir = self.root_dir / job_id
        meta_path = job_dir / "meta.json"
        if not meta_path.exists():
            return None

        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        if time.time() > meta["expires_at"]:
            self.delete_job(job_id)
            return None

        output_path = job_dir / meta["output_filename"]
        if not output_path.exists():
            return None

        return JobArtifactRecord(
            job_id=job_id,
            filename=meta["filename"],
            mime_type=meta["mime_type"],
            output_path=output_path,
            size=meta["size"],
            original_size=meta.get("original_size"),
            created_at=meta["created_at"],
            expires_at=meta["expires_at"],
        )

    def delete_job(self, job_id: str) -> bool:
        self._validate_job_id(job_id)
        job_dir = self.root_dir / job_id
        if not job_dir.exists():
            return False
        shutil.rmtree(job_dir, ignore_errors=True)
        return True

    def purge_expired_jobs(self, now: float | None = None) -> int:
        ts = now if now is not None else time.time()
        purged = 0
        if not self.root_dir.exists():
            return 0

        for entry in self.root_dir.iterdir():
            if not entry.is_dir():
                continue
            meta_path = entry / "meta.json"
            expired = False
            if meta_path.exists():
                try:
                    meta = json.loads(meta_path.read_text(encoding="utf-8"))
                    expired = ts > float(meta.get("expires_at", 0))
                except (ValueError, KeyError, OSError):
                    expired = True
            else:
                expired = (ts - entry.stat().st_mtime) > self.ttl_seconds

            if expired:
                shutil.rmtree(entry, ignore_errors=True)
                purged += 1

        return purged
