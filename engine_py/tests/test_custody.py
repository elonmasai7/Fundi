"""Exercise format-v1 canonical encoding, signatures, and fail-closed verification."""

from __future__ import annotations

import base64
import json
from dataclasses import replace
from pathlib import Path

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from fundi_engine.custody import (
    CustodyError,
    DOMAIN_TAG,
    HazardCode,
    IntegrityAndDecision,
    IntegrityOnly,
    NotRederivedReason,
    PackBytes,
    ReasonCode,
    RecordInputs,
    VerifyContext,
    decode_message,
    encode_message,
    issue,
    public_key_from_seed,
    verify,
)
from fundi_engine.engine import ENGINE_VERSION
from fundi_engine.models import Condition, Disposition

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = json.loads((ROOT / "fixtures" / "custody.json").read_text())
VECTOR = FIXTURES["vectors"][0]


def _decode(value: str) -> bytes:
    """Decode a URL-safe base64 fixture without padding."""
    return base64.urlsafe_b64decode(value + "=" * ((4 - len(value) % 4) % 4))


def _encode(value: bytes) -> str:
    """Encode an envelope using the protocol's unpadded URL-safe alphabet."""
    return "FUNDI1." + base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")


def _inputs() -> RecordInputs:
    """Recreate the generated vector's strongly typed inputs."""
    fields = VECTOR["inputs"]
    return RecordInputs(
        engine_version=fields["engine_version"],
        region=fields["region"],
        pack_version=fields["pack_version"],
        pack_digest=_decode(fields["pack_digest_b64url"]),
        issued_day=fields["issued_day"],
        class_id=fields["class_id"],
        condition=Condition(fields["condition"]),
        confidence_bp=fields["confidence_bp"],
        swollen_battery_bp=fields["swollen_battery_bp"],
        disposition=Disposition(fields["disposition"]),
        value_minor=fields["value_minor"],
        currency=fields["currency"],
        hazards=tuple(HazardCode(item) for item in fields["hazards"]),
        reason=ReasonCode(fields["reason"]),
    )


def _message_offsets(message: bytes) -> dict[str, int]:
    """Locate variable-length fields without relying on hard-coded offsets."""
    position = len(DOMAIN_TAG) + 32
    offsets: dict[str, int] = {}
    offsets["engine_length"] = position
    position += 1 + message[position]
    offsets["region"] = position
    position += 2
    offsets["pack_version_length"] = position
    position += 1 + message[position]
    offsets["digest"] = position
    position += 32 + 4
    offsets["class_length"] = position
    position += 1 + message[position]
    offsets["condition"] = position
    position += 1
    offsets["confidence"] = position
    position += 2
    offsets["swelling_flag"] = position
    flag = message[position]
    position += 1 + (2 if flag == 1 else 0)
    offsets["disposition"] = position
    position += 1
    offsets["value"] = position
    position += 8 + 3
    offsets["hazard_count"] = position
    return offsets


def _verify_untrusted(envelope: bytes) -> None:
    """Assert an arbitrary envelope never reaches the positive verifier state."""
    try:
        verify(_encode(envelope), VerifyContext(None, ENGINE_VERSION))
    except CustodyError:
        return
    raise AssertionError("an untrusted envelope was accepted")


def test_generated_vector_matches_message_signature_and_text() -> None:
    """Match exact Python reference bytes to the generated committed vector."""
    seed = _decode(VECTOR["seed_b64url"])
    text = issue(_inputs(), seed)
    envelope = _decode(text.removeprefix("FUNDI1."))
    assert text == VECTOR["text"]
    assert envelope[:-64] == _decode(VECTOR["message_b64url"])
    assert envelope[-64:] == _decode(VECTOR["signature_b64url"])
    assert encode_message(decode_message(envelope[:-64])) == envelope[:-64]


def test_rfc8032_section_7_1_vector_one_matches_library() -> None:
    """Check the approved Python Ed25519 library against RFC 8032 vector one."""
    vector = FIXTURES["rfc8032_test_vector_1"]
    seed = _decode(vector["seed_b64url"])
    private_key = Ed25519PrivateKey.from_private_bytes(seed)
    public_key = public_key_from_seed(seed)
    signature = private_key.sign(b"")
    assert public_key == _decode(vector["public_key_b64url"])
    assert signature == _decode(vector["signature_b64url"])


def test_level_two_rederives_the_decision_from_exact_pack_bytes() -> None:
    """Require the exact raw pack digest and current engine for level two."""
    raw_pack = (ROOT / "regions" / "KE.json").read_bytes()
    pack = PackBytes.from_bytes(raw_pack)
    result = verify(VECTOR["text"], VerifyContext(pack, ENGINE_VERSION))
    assert isinstance(result.assurance, IntegrityAndDecision)


def test_no_pack_returns_integrity_only() -> None:
    """A valid signature without a pack proves integrity but not re-derivation."""
    result = verify(VECTOR["text"], VerifyContext(None, ENGINE_VERSION))
    assert result.assurance == IntegrityOnly(NotRederivedReason.PACK_NOT_AVAILABLE)


def test_different_engine_version_returns_integrity_only() -> None:
    """A valid signature with a different verifier engine is not re-derived."""
    pack = PackBytes.from_bytes((ROOT / "regions" / "KE.json").read_bytes())
    result = verify(VECTOR["text"], VerifyContext(pack, "9.9.9"))
    assert result.assurance == IntegrityOnly(NotRederivedReason.ENGINE_VERSION_DIFFERS)


def test_changed_raw_pack_bytes_fail_digest_check() -> None:
    """Whitespace-only file changes still alter the exact-byte pack digest."""
    original = (ROOT / "regions" / "KE.json").read_bytes()
    altered = PackBytes.from_bytes(original + b"\n")
    with pytest.raises(CustodyError, match="PackMismatch"):
        verify(VECTOR["text"], VerifyContext(altered, ENGINE_VERSION))


def test_signed_but_wrong_decision_fails_recomputation() -> None:
    """A valid signer cannot make an incorrect engine result pass level two."""
    fields = _inputs()
    altered = replace(fields, value_minor=fields.value_minor + 1)
    text = issue(altered, _decode(VECTOR["seed_b64url"]))
    pack = PackBytes.from_bytes((ROOT / "regions" / "KE.json").read_bytes())
    with pytest.raises(CustodyError, match="RecomputeMismatch"):
        verify(text, VerifyContext(pack, ENGINE_VERSION))


def test_every_single_bit_flip_in_a_valid_envelope_is_rejected() -> None:
    """Exhaustively reject any one-bit mutation across message and signature."""
    envelope = _decode(VECTOR["text"].removeprefix("FUNDI1."))
    for byte_index in range(len(envelope)):
        for bit_index in range(8):
            changed = bytearray(envelope)
            changed[byte_index] ^= 1 << bit_index
            _verify_untrusted(bytes(changed))


def test_every_truncation_and_one_byte_extension_is_rejected() -> None:
    """Reject every truncated envelope and an appended trailing byte."""
    envelope = _decode(VECTOR["text"].removeprefix("FUNDI1."))
    for end in range(len(envelope)):
        _verify_untrusted(envelope[:end])
    _verify_untrusted(envelope + b"\x00")


def test_strict_text_form_rejects_padding_whitespace_and_oversize() -> None:
    """Reject invalid base64url characters and text beyond the protocol cap."""
    valid = VECTOR["text"]
    for text in (valid + "=", valid + " ", valid.replace("FUNDI1.", "FUNDI1.+"), "FUNDI1." + "A" * 900):
        with pytest.raises(CustodyError, match="MalformedEnvelope"):
            verify(text, VerifyContext(None, ENGINE_VERSION))


def test_wrong_domain_and_future_version_have_distinct_errors() -> None:
    """Distinguish a malformed domain from an unsupported future format tag."""
    message = _decode(VECTOR["message_b64url"])
    wrong = b"x" * len(DOMAIN_TAG) + message[len(DOMAIN_TAG):]
    future = b"fundi.passport.v2" + message[len(DOMAIN_TAG):]
    with pytest.raises(CustodyError, match="MalformedEnvelope"):
        decode_message(wrong)
    with pytest.raises(CustodyError, match="UnsupportedVersion"):
        decode_message(future)


def test_unknown_enum_codes_are_rejected() -> None:
    """Reject unknown condition, disposition, and reason registry codes."""
    message = bytearray(_decode(VECTOR["message_b64url"]))
    offsets = _message_offsets(message)
    for field in ("condition", "disposition"):
        changed = bytearray(message)
        changed[offsets[field]] = 255
        with pytest.raises(CustodyError, match="UnknownEnumCode"):
            decode_message(bytes(changed))
    changed = bytearray(message)
    changed[-1] = 255
    with pytest.raises(CustodyError, match="UnknownEnumCode"):
        decode_message(bytes(changed))

    offsets = _message_offsets(message)
    unknown_hazard = bytearray(message)
    count_offset = offsets["hazard_count"]
    unknown_hazard[count_offset] = 1
    unknown_hazard.insert(count_offset + 1, 255)
    with pytest.raises(CustodyError, match="UnknownEnumCode"):
        decode_message(bytes(unknown_hazard))


def test_invalid_swelling_flag_and_basis_points_are_rejected() -> None:
    """Reject non-binary flags and scores greater than the protocol maximum."""
    message = bytearray(_decode(VECTOR["message_b64url"]))
    offsets = _message_offsets(message)
    bad_flag = bytearray(message)
    bad_flag[offsets["swelling_flag"]] = 2
    with pytest.raises(CustodyError, match="InvalidFlag"):
        decode_message(bytes(bad_flag))
    bad_score = bytearray(message)
    bad_score[offsets["confidence"]:offsets["confidence"] + 2] = (10_001).to_bytes(2, "big")
    with pytest.raises(CustodyError, match="ValueOutOfRange"):
        decode_message(bytes(bad_score))


def test_negative_value_and_noncanonical_hazards_are_rejected() -> None:
    """Reject negative signed money and repeated hazard codes."""
    message = bytearray(_decode(VECTOR["message_b64url"]))
    offsets = _message_offsets(message)
    negative = bytearray(message)
    negative[offsets["value"]:offsets["value"] + 8] = (-1).to_bytes(8, "big", signed=True)
    with pytest.raises(CustodyError, match="NegativeValue"):
        decode_message(bytes(negative))
    duplicate = bytearray(message)
    count_offset = offsets["hazard_count"]
    duplicate[count_offset] = 2
    duplicate.insert(len(duplicate) - 1, 1)
    duplicate.insert(len(duplicate) - 1, 1)
    with pytest.raises(CustodyError, match="HazardsNotCanonical"):
        decode_message(bytes(duplicate))



def test_field_length_and_ascii_rules_are_enforced() -> None:
    """Reject overlong fields and lower-case region identifiers at decode time."""
    message = bytearray(_decode(VECTOR["message_b64url"]))
    offsets = _message_offsets(message)
    class_length_offset = offsets["class_length"]
    too_long = bytearray(message)
    too_long[class_length_offset] = 65
    with pytest.raises(CustodyError, match="FieldTooLong"):
        decode_message(bytes(too_long))
    invalid_region = bytearray(message)
    invalid_region[offsets["region"]] = ord("k")
    with pytest.raises(CustodyError, match="InvalidCharset"):
        decode_message(bytes(invalid_region))


def test_record_rejects_bad_currency_and_value() -> None:
    """Validate values at record construction so illegal records cannot sign."""
    inputs = _inputs()
    seed = _decode(VECTOR["seed_b64url"])
    public_key = public_key_from_seed(seed)
    valid = decode_message(_decode(VECTOR["message_b64url"]))
    with pytest.raises(CustodyError, match="InvalidCharset"):
        replace(valid, currency="kes")
    with pytest.raises(CustodyError, match="NegativeValue"):
        replace(valid, value_minor=-1)
    assert inputs.class_id == valid.class_id
    assert len(public_key) == 32


def test_issue_rejects_overlong_record_strings_and_unknown_enum_inputs() -> None:
    """Reject malformed caller records before canonical encoding can index registries."""
    seed = _decode(VECTOR["seed_b64url"])
    with pytest.raises(CustodyError, match="FieldTooLong"):
        issue(replace(_inputs(), engine_version="v" * 33), seed)
    with pytest.raises(CustodyError, match="FieldTooLong"):
        issue(replace(_inputs(), class_id="a" * 65), seed)
    with pytest.raises(CustodyError, match="UnknownEnumCode"):
        issue(replace(_inputs(), condition="UnknownCondition"), seed)
