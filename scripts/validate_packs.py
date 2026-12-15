"""Validate every shipped region JSON file against schema and engine rules."""

from __future__ import annotations

import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "engine_py"))
from fundi_engine import FundiError, parse_pack  # noqa: E402


def main() -> int:
    """Exit non-zero when a region pack violates schema or semantic invariants."""
    schema = json.loads((ROOT / "schemas" / "region_pack.schema.json").read_text(encoding="utf-8"))
    validator = Draft202012Validator(schema)
    files = sorted((ROOT / "regions").glob("*.json"))
    if not files:
        print("No region packs found", file=sys.stderr)
        return 1
    for path in files:
        pack = json.loads(path.read_text(encoding="utf-8"))
        errors = list(validator.iter_errors(pack))
        if errors:
            for error in errors:
                print(f"{path}: {error.message}", file=sys.stderr)
            return 1
        try:
            parse_pack(pack)
        except FundiError as exc:
            print(f"{path}: {exc.code}", file=sys.stderr)
            return 1
        if pack["data_status"] != "illustrative":
            print(f"{path}: example packs must remain illustrative", file=sys.stderr)
            return 1
        print(f"OK {path.relative_to(ROOT)} v{pack['version']} ({pack['currency']})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
