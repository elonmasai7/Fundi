"""Shared-fixture tests for exact reference-engine outputs."""

from __future__ import annotations

import json
from pathlib import Path

from fundi_engine import assess

ROOT = Path(__file__).resolve().parents[2]


def _packs() -> dict[str, object]:
    regions = {
        code: json.loads((ROOT / "regions" / f"{code}.json").read_text())
        for code in ("KE", "DE")
    }
    fixtures = json.loads((ROOT / "fixtures" / "packs.json").read_text())
    return {**regions, **fixtures}


def test_all_shared_parity_fixtures() -> None:
    """Match every frozen fixture output exactly."""
    packs = _packs()
    fixture = json.loads((ROOT / "fixtures" / "cases.json").read_text())
    assert len(fixture["cases"]) >= 40
    for case in fixture["cases"]:
        actual = assess(case["request"], packs[case["pack_ref"]])
        assert actual == case["expected_passport_or_error"], case["name"]
