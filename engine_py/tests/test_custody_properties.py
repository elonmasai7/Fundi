"""Property tests for signed-passport validity and hazard precedence."""

from __future__ import annotations

import base64
import hashlib
import json
from dataclasses import replace
from pathlib import Path

from hypothesis import assume, given, settings, strategies as st

from fundi_engine.custody import (
    HazardCode,
    PackBytes,
    ReasonCode,
    RecordInputs,
    VerifyContext,
    decode_message,
    encode_message,
    issue,
    verify,
)
from fundi_engine.engine import ENGINE_VERSION, assess_typed
from fundi_engine.models import AssessRequest, ConfidenceBp, Condition, Disposition

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = json.loads((ROOT / "fixtures" / "custody.json").read_text())
VECTOR = FIXTURE["vectors"][0]


def _seed() -> bytes:
    """Decode the committed deterministic test seed."""
    value = VECTOR["seed_b64url"]
    padding = "=" * ((4 - len(value) % 4) % 4)
    return base64.urlsafe_b64decode(value + padding)


@settings(max_examples=40, deadline=None)
@given(
    confidence=st.integers(min_value=0, max_value=10_000),
    condition=st.sampled_from(list(Condition)),
    issued_day=st.integers(min_value=0, max_value=(1 << 32) - 1),
)
def test_every_valid_record_issued_by_reference_roundtrips(
    confidence: int, condition: Condition, issued_day: int
) -> None:
    """Property-check issue and verification over valid conditions and scores."""
    pack_bytes = (ROOT / "regions" / "KE.json").read_bytes()
    pack = PackBytes.from_bytes(pack_bytes).parsed_pack
    request = AssessRequest("smartphone", ConfidenceBp(confidence), None, condition, None)
    passport = assess_typed(request, pack)
    fields = RecordInputs(
        engine_version=ENGINE_VERSION,
        region=pack.region,
        pack_version=str(pack.version),
        pack_digest=hashlib.sha256(pack_bytes).digest(),
        issued_day=issued_day,
        class_id=request.class_id,
        condition=condition,
        confidence_bp=confidence,
        swollen_battery_bp=None,
        disposition=Disposition(passport["disposition"]),
        value_minor=passport["value_minor"],
        currency=passport["currency"],
        hazards=tuple(HazardCode(item) for item in passport["hazards"]),
        reason=ReasonCode(passport["reason"]),
    )
    text = issue(fields, _seed())
    outcome = verify(text, VerifyContext(None, ENGINE_VERSION))
    assert outcome.record.issued_day == issued_day
    encoded = encode_message(outcome.record)
    assert decode_message(encoded) == outcome.record


@settings(max_examples=40, deadline=None)
@given(
    confidence=st.integers(min_value=0, max_value=10_000),
    swelling=st.integers(min_value=7_000, max_value=10_000),
)
def test_swollen_battery_override_survives_signed_record(
    confidence: int, swelling: int
) -> None:
    """Ensure a battery hazard remains Hazardous after signing and verifying."""
    pack_bytes = (ROOT / "regions" / "KE.json").read_bytes()
    pack = PackBytes.from_bytes(pack_bytes).parsed_pack
    request = AssessRequest(
        "smartphone", ConfidenceBp(confidence), ConfidenceBp(swelling), Condition.POWERS_ON, None
    )
    passport = assess_typed(request, pack)
    fields = RecordInputs(
        engine_version=ENGINE_VERSION,
        region=pack.region,
        pack_version=str(pack.version),
        pack_digest=hashlib.sha256(pack_bytes).digest(),
        issued_day=20_000,
        class_id=request.class_id,
        condition=request.condition,
        confidence_bp=confidence,
        swollen_battery_bp=swelling,
        disposition=Disposition(passport["disposition"]),
        value_minor=passport["value_minor"],
        currency=passport["currency"],
        hazards=tuple(HazardCode(item) for item in passport["hazards"]),
        reason=ReasonCode(passport["reason"]),
    )
    outcome = verify(issue(fields, _seed()), VerifyContext(None, ENGINE_VERSION))
    assert outcome.record.disposition is Disposition.HAZARDOUS
    assert outcome.record.value_minor == 0


@settings(max_examples=40, deadline=None)
@given(
    first_day=st.integers(min_value=0, max_value=(1 << 32) - 1),
    second_day=st.integers(min_value=0, max_value=(1 << 32) - 1),
)
def test_encoding_is_injective_for_distinct_issue_days(
    first_day: int, second_day: int
) -> None:
    """Distinct valid issue days must produce distinct canonical message bytes."""
    assume(first_day != second_day)
    pack_bytes = (ROOT / "regions" / "KE.json").read_bytes()
    pack = PackBytes.from_bytes(pack_bytes).parsed_pack
    request = AssessRequest(
        "smartphone", ConfidenceBp(9_500), None, Condition.DEAD, None
    )
    passport = assess_typed(request, pack)
    fields = RecordInputs(
        engine_version=ENGINE_VERSION,
        region=pack.region,
        pack_version=str(pack.version),
        pack_digest=hashlib.sha256(pack_bytes).digest(),
        issued_day=first_day,
        class_id=request.class_id,
        condition=request.condition,
        confidence_bp=9_500,
        swollen_battery_bp=None,
        disposition=Disposition(passport["disposition"]),
        value_minor=passport["value_minor"],
        currency=passport["currency"],
        hazards=tuple(HazardCode(item) for item in passport["hazards"]),
        reason=ReasonCode(passport["reason"]),
    )
    first_text = issue(fields, _seed())
    second_fields = replace(fields, issued_day=second_day)
    second_text = issue(second_fields, _seed())
    first_envelope = base64.urlsafe_b64decode(
        first_text.removeprefix("FUNDI1.")
        + "=" * ((4 - len(first_text.removeprefix("FUNDI1.")) % 4) % 4)
    )
    second_envelope = base64.urlsafe_b64decode(
        second_text.removeprefix("FUNDI1.")
        + "=" * ((4 - len(second_text.removeprefix("FUNDI1.")) % 4) % 4)
    )
    assert first_envelope[:-64] != second_envelope[:-64]
