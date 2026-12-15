"""Command-line JSON adapter for local parity and manual engine inspection."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from .engine import assess


def main() -> int:
    """Read one request/pack JSON document and write one result JSON document."""
    parser = argparse.ArgumentParser(description="Assess a device with Fundi's Python engine")
    parser.add_argument("--input", type=Path, default=Path("-"), help="JSON file or stdin")
    args = parser.parse_args()
    try:
        raw: Any = json.loads(sys.stdin.read() if str(args.input) == "-" else args.input.read_text())
        result = assess(raw.get("request"), raw.get("pack"))
        print(json.dumps(result, sort_keys=True))
        return 0 if "error" not in result else 2
    except (OSError, json.JSONDecodeError, AttributeError) as exc:
        print(json.dumps({"error": "invalid_input_document", "detail": str(exc)}), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
