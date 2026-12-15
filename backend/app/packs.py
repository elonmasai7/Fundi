"""Load and validate region packs against schema and engine semantics."""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

from fundi_engine import FundiError, parse_pack


class PackStore:
    """Read immutable versioned pack files from the configured region directory."""

    def __init__(self, regions_dir: Path, schema_path: Path) -> None:
        self._regions_dir = regions_dir
        self._schema = json.loads(schema_path.read_text(encoding="utf-8"))
        Draft202012Validator.check_schema(self._schema)
        self._validator = Draft202012Validator(self._schema)

    def list_regions(self) -> list[dict[str, Any]]:
        """Return metadata for every valid region pack on disk."""
        regions: list[dict[str, Any]] = []
        for path in sorted(self._regions_dir.glob("*.json")):
            pack, _, _ = self.load(path.stem)
            regions.append({
                "region": pack["region"], "version": pack["version"],
                "currency": pack["currency"], "locale": pack["locale"],
                "data_status": pack["data_status"],
            })
        return regions

    def load(self, region: str) -> tuple[dict[str, Any], str, bytes]:
        """Return a schema- and semantic-validated pack, ETag, and source bytes."""
        if not re.fullmatch(r"[A-Z0-9_-]{2,16}", region):
            raise FundiError("invalid_pack_region")
        path = self._regions_dir / f"{region}.json"
        if not path.is_file():
            raise FundiError("region_not_found")
        raw = path.read_bytes()
        try:
            pack = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise FundiError("invalid_pack_json") from exc
        errors = sorted(self._validator.iter_errors(pack), key=lambda error: list(error.path))
        if errors:
            raise FundiError("pack_schema_invalid")
        parse_pack(pack)
        etag = hashlib.sha256(raw).hexdigest()
        return pack, f'"{etag}"', raw
