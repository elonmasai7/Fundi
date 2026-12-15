"""Generate deterministic signed-passport fixtures from the Python reference."""

from __future__ import annotations

import base64
import hashlib
import json
from pathlib import Path
from typing import cast

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from fundi_engine.custody import (
    HazardCode,
    ReasonCode,
    RecordInputs,
    _record_from_inputs,
    encode_message,
    issue,
)
from fundi_engine.engine import ENGINE_VERSION, assess_typed
from fundi_engine.models import AssessRequest, ConfidenceBp, Condition, Disposition
from fundi_engine.validation import parse_pack

ROOT = Path(__file__).resolve().parents[1]
OUTPUT_PATH = ROOT / "fixtures" / "custody.json"
RFC8032_SEED_B64URL = "nWGxne_9WmC6hEr0kuwsxERJxWl7MmkZcDusAxyuf2A"
TEST_SEED = bytes(range(32))


def encode_b64url(value: bytes) -> str:
    """Encode bytes as unpadded URL-safe Base64."""
    return base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")


def decode_b64url(value: str) -> bytes:
    """Decode unpadded URL-safe Base64 from this deterministic fixture source."""
    return base64.urlsafe_b64decode(value + "=" * ((4 - len(value) % 4) % 4))


def build_vector() -> dict[str, object]:
    """Build one valid vector from the committed Kenya region-pack bytes."""
    pack_bytes = (ROOT / "regions" / "KE.json").read_bytes()
    pack = parse_pack(json.loads(pack_bytes))
    request = AssessRequest("smartphone", ConfidenceBp(9_500), None, Condition.DEAD, None)
    passport = assess_typed(request, pack)
    inputs = RecordInputs(
        engine_version=ENGINE_VERSION,
        region=pack.region,
        pack_version=str(pack.version),
        pack_digest=hashlib.sha256(pack_bytes).digest(),
        issued_day=20_000,
        class_id=request.class_id,
        condition=request.condition,
        confidence_bp=request.confidence_bp,
        swollen_battery_bp=None,
        disposition=Disposition(cast(str, passport["disposition"])),
        value_minor=cast(int, passport["value_minor"]),
        currency=cast(str, passport["currency"]),
        hazards=tuple(HazardCode(item) for item in cast(list[str], passport["hazards"])),
        reason=ReasonCode(cast(str, passport["reason"])),
    )
    record = _record_from_inputs(inputs, _public_key(TEST_SEED))
    message = encode_message(record)
    text = issue(inputs, TEST_SEED)
    envelope = decode_b64url(text.removeprefix("FUNDI1."))
    signature = envelope[-64:]
    return {
        "name": "kenya_smartphone_dead",
        "seed_b64url": encode_b64url(TEST_SEED),
        "inputs": {
            "engine_version": inputs.engine_version,
            "region": inputs.region,
            "pack_version": inputs.pack_version,
            "pack_digest_b64url": encode_b64url(inputs.pack_digest),
            "issued_day": inputs.issued_day,
            "class_id": inputs.class_id,
            "condition": inputs.condition.value,
            "confidence_bp": inputs.confidence_bp,
            "swollen_battery_bp": inputs.swollen_battery_bp,
            "disposition": inputs.disposition.value,
            "value_minor": inputs.value_minor,
            "currency": inputs.currency,
            "hazards": [item.value for item in inputs.hazards],
            "reason": inputs.reason.value,
        },
        "message_b64url": encode_b64url(message),
        "signature_b64url": encode_b64url(signature),
        "text": text,
    }


def _public_key(seed: bytes) -> bytes:
    """Derive a raw Ed25519 public key using the approved Python library."""
    key = Ed25519PrivateKey.from_private_bytes(seed)
    return key.public_key().public_bytes(
        serialization.Encoding.Raw, serialization.PublicFormat.Raw
    )


def build_rfc8032_vector() -> dict[str, str]:
    """Reproduce RFC 8032 section 7.1 test vector 1 using the reference library."""
    seed = decode_b64url(RFC8032_SEED_B64URL)
    key = Ed25519PrivateKey.from_private_bytes(seed)
    public_key = _public_key(seed)
    signature = key.sign(b"")
    return {
        "seed_b64url": RFC8032_SEED_B64URL,
        "public_key_b64url": encode_b64url(public_key),
        "signature_b64url": encode_b64url(signature),
    }


def main() -> None:
    """Write stable fixtures so CI can detect nondeterministic generators."""
    document = {
        "format": "FUNDI1",
        "vectors": [build_vector()],
        "rfc8032_test_vector_1": build_rfc8032_vector(),
    }
    OUTPUT_PATH.write_text(json.dumps(document, indent=2, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
