from pathlib import Path
from tempfile import gettempdir
from pydantic_settings import BaseSettings, SettingsConfigDict


class GatewaySettings(BaseSettings):
    """Runtime settings for the FormatFlow Phase 4 API & Enterprise Gateway."""

    data_dir: Path = Path(gettempdir()) / "formatflow_gateway"
    worker_url: str = "http://localhost:8000"
    ai_url: str = "http://localhost:8001"
    default_rate_limit_rpm: int = 60
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    model_config = SettingsConfigDict(env_prefix="FORMATFLOW_GW_", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = GatewaySettings()
