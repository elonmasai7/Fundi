"""Property tests for safety precedence and output invariants."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from fundi_engine import assess

hypothesis = pytest.importorskip("hypothesis")
given = hypothesis.given
st = hypothesis.strategies

ROOT = Path(__file__).resolve().parents[2]
KE = json.loads((ROOT / "regions" / "KE.json").read_text())


@given(confidence=st.integers(min_value=0, max_value=10_000), swelling=st.integers(min_value=KE["rules"]["swell_threshold_bp"], max_value=10_000))
def test_swollen_battery_hazard_precedes_confidence_and_price(confidence: int, swelling: int) -> None:
    request = {
        "class_id": "smartphone",
        "confidence_bp": confidence,
        "swollen_battery_bp": swelling,
        "condition": "PowersOn",
        "location": None,
    }
    result = assess(request, KE)
    assert result["disposition"] == "Hazardous"
    assert result["value_minor"] == 0


@given(confidence=st.integers(min_value=0, max_value=10_000), condition=st.sampled_from(
    ["PowersOn", "MinorFault", "Dead", "Damaged"]
))
def test_output_money_is_non_negative(confidence: int, condition: str) -> None:
    request = {
        "class_id": "smartphone",
        "confidence_bp": confidence,
        "swollen_battery_bp": None,
        "condition": condition,
        "location": None,
    }
    result = assess(request, KE)
    assert "error" in result or int(result["value_minor"]) >= 0


@given(confidence=st.integers(min_value=0, max_value=10_000))
def test_destinations_are_capped(confidence: int) -> None:
    request = {
        "class_id": "smartphone",
        "confidence_bp": confidence,
        "swollen_battery_bp": None,
        "condition": "PowersOn",
        "location": None,
    }
    result = assess(request, KE)
    assert "error" in result or len(result["destinations"]) <= 3


@given(lat=st.floats(min_value=-90, max_value=90, allow_nan=False, allow_infinity=False),
       lng=st.floats(min_value=-180, max_value=180, allow_nan=False, allow_infinity=False))
def test_destinations_are_sorted_by_distance_then_partner_id(lat: float, lng: float) -> None:
    fixture_packs = json.loads((ROOT / "fixtures" / "packs.json").read_text())
    tie_pack = fixture_packs["TEST_TIE"]
    request = {
        "class_id": "smartphone", "confidence_bp": 9000,
        "swollen_battery_bp": None, "condition": "PowersOn",
        "location": {"lat": lat, "lng": lng},
    }
    result = assess(request, tie_pack)
    destinations = result["destinations"]
    assert len(destinations) <= 3
    assert destinations == sorted(destinations, key=lambda item: (item["distance_m"], item["partner_id"]))
