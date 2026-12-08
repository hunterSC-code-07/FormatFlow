from pathlib import Path
from tempfile import gettempdir
from pydantic_settings import BaseSettings, SettingsConfigDict


class WorkerSettings(BaseSettings):
    """Runtime settings for the FormatFlow Dockerized CLI worker service."""

    temp_dir: Path = Path(gettempdir()) / "formatflow_jobs"
    ttl_seconds: int = 5400  # 1.5 hours (within 1-2 hour privacy window)
    cleanup_interval_seconds: int = 300
    max_upload_mb: int = 100
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    model_config = SettingsConfigDict(env_prefix="FORMATFLOW_", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


settings = WorkerSettings()
