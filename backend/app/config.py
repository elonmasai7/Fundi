"""Environment-backed configuration for the optional FastAPI service."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True, slots=True)
class Settings:
    """Hold deployment settings without embedding secrets in source code."""

    regions_dir: Path
    schema_path: Path
    cors_origins: tuple[str, ...]
    log_level: str


def get_settings() -> Settings:
    """Load configuration from environment variables with safe local defaults."""
    root = Path(__file__).resolve().parents[2]
    raw_origins = os.getenv("FUNDI_CORS_ORIGINS", "http://localhost:5173")
    return Settings(
        regions_dir=Path(os.getenv("FUNDI_REGIONS_DIR", str(root / "regions"))),
        schema_path=Path(os.getenv("FUNDI_SCHEMA_PATH", str(root / "schemas" / "region_pack.schema.json"))),
        cors_origins=tuple(origin.strip() for origin in raw_origins.split(",") if origin.strip()),
        log_level=os.getenv("FUNDI_LOG_LEVEL", "INFO").upper(),
    )
