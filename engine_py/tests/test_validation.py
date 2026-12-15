"""Boundary tests for numeric conversion and pack validation."""

from __future__ import annotations

import json
from pathlib import Path

from fundi_engine import assess

ROOT = Path(__file__).resolve().parents[2]
KE = json.loads((ROOT / "regions" / "KE.json").read_text())


def _request(**changes: object) -> dict[str, object]:
    value: dict[str, object] = {
        "class_id": "smartphone", "confidence_bp": 9000,
        "swollen_battery_bp": None, "condition": "PowersOn", "location": None,
    }
    value.update(changes)
    return value


def test_confidence_above_range_is_error_not_clamped() -> None:
    assert assess(_request(confidence_bp=10_001), KE) == {"error": "confidence_out_of_range"}


def test_nan_like_coordinate_is_rejected() -> None:
    assert assess(_request(location={"lat": "NaN", "lng": 0}), KE) == {"error": "invalid_location"}


def test_unknown_class_is_not_a_validation_error() -> None:
    result = assess(_request(class_id="unknown_class"), KE)
    assert result["reason"] == "UnknownClass"
    assert result["value_minor"] == 0
