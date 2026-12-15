"""Run all Python shared-fixture assertions as a local parity preflight."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "engine_py"))
from fundi_engine import assess  # noqa: E402


def main() -> int:
    """Compare reference-engine outputs to every checked-in expected fixture."""
    region_packs = {
        code: json.loads((ROOT / "regions" / f"{code}.json").read_text(encoding="utf-8"))
        for code in ("KE", "DE")
    }
    fixture_packs = json.loads((ROOT / "fixtures" / "packs.json").read_text(encoding="utf-8"))
    region_packs.update(fixture_packs)
    fixture = json.loads((ROOT / "fixtures" / "cases.json").read_text(encoding="utf-8"))
    cases = fixture.get("cases", [])
    if len(cases) < 40:
        print("Parity fixture set must contain at least 40 cases", file=sys.stderr)
        return 1
    for case in cases:
        actual = assess(case["request"], region_packs[case["pack_ref"]])
        if actual != case["expected_passport_or_error"]:
            print(f"Parity mismatch: {case['name']}", file=sys.stderr)
            print(f"expected={case['expected_passport_or_error']}", file=sys.stderr)
            print(f"actual={actual}", file=sys.stderr)
            return 1
    print(f"Python reference parity: {len(cases)} fixtures passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
