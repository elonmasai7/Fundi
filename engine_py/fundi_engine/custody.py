"""Implement canonical signed-passport records and offline verification."""

from __future__ import annotations

import base64
import binascii
import hashlib
import json
import re
from dataclasses import dataclass
from enum import StrEnum
from typing import TypeAlias, cast

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)

from .engine import assess_typed
from .errors import FundiError
from .models import (
    AssessRequest,
    ConfidenceBp,
    Condition,
    Disposition,
    RegionPack,
)
from .validation import parse_pack

DOMAIN_TAG = b"fundi.passport.v1"
DOMAIN_PREFIX = b"fundi.passport.v"
TEXT_PREFIX = "FUNDI1."
SIGNATURE_BYTES = 64
PUBLIC_KEY_BYTES = 32
DIGEST_BYTES = 32
SEED_BYTES = 32
MAX_ENVELOPE_BYTES = 512
MAX_HAZARDS = 16
MAX_TEXT_BYTES = len(TEXT_PREFIX) + (MAX_ENVELOPE_BYTES * 4 + 2) // 3
MIN_MESSAGE_BYTES = 111
MIN_ENVELOPE_BYTES = MIN_MESSAGE_BYTES + SIGNATURE_BYTES
BASIS_POINTS_MAX = 10_000
U32_MAX = (1 << 32) - 1
I64_MAX = (1 << 63) - 1
CLASS_PATTERN = re.compile(r"[a-z0-9_]{1,64}\Z")
VERSION_PATTERN = re.compile(r"[0-9A-Za-z._+-]{1,32}\Z")
REGION_PATTERN = re.compile(r"[A-Z]{2}\Z")
CURRENCY_PATTERN = re.compile(r"[A-Z]{3}\Z")
BASE64URL_PATTERN = re.compile(r"[A-Za-z0-9_-]+\Z")


class CustodyError(ValueError):
    """Represent a fail-closed custody failure with its stable error code."""

    def __init__(self, code: str) -> None:
        """Create an error whose code is one of the format-v1 error names."""
        self.code = code
        super().__init__(code)


class HazardCode(StrEnum):
    """Identify a hazard using its append-only format-v1 code."""

    SWOLLEN_LITHIUM_BATTERY = "SwollenLithiumBattery"


class ReasonCode(StrEnum):
    """Identify a decision reason using its append-only format-v1 code."""

    BATTERY_SWELLING = "BatterySwelling"
    REGIONAL_HAZARD_CLASS = "RegionalHazardClass"
    LOW_CONFIDENCE = "LowConfidence"
    UNKNOWN_CLASS = "UnknownClass"
    REPAIR_BEATS_PARTS = "RepairBeatsParts"
    PARTS_BEAT_SCRAP = "PartsBeatScrap"
    SAFE_METAL_RECOVERY = "SafeMetalRecovery"


class NotRederivedReason(StrEnum):
    """Explain why level-2 decision recomputation was not performed."""

    PACK_NOT_AVAILABLE = "PackNotAvailable"
    ENGINE_VERSION_DIFFERS = "EngineVersionDiffers"


@dataclass(frozen=True, slots=True)
class PassportRecord:
    """Store every field covered by a format-v1 Ed25519 signature."""

    signer_public_key: bytes
    engine_version: str
    region: str
    pack_version: str
    pack_digest: bytes
    issued_day: int
    class_id: str
    condition: Condition
    confidence_bp: int
    swollen_battery_bp: int | None
    disposition: Disposition
    value_minor: int
    currency: str
    hazards: tuple[HazardCode, ...]
    reason: ReasonCode

    def __post_init__(self) -> None:
        """Reject invalid domain values before they can be encoded or signed."""
        _validate_record(self)


@dataclass(frozen=True, slots=True)
class RecordInputs:
    """Hold caller-supplied record fields before the public key is derived."""

    engine_version: str
    region: str
    pack_version: str
    pack_digest: bytes
    issued_day: int
    class_id: str
    condition: Condition
    confidence_bp: int
    swollen_battery_bp: int | None
    disposition: Disposition
    value_minor: int
    currency: str
    hazards: tuple[HazardCode, ...]
    reason: ReasonCode


@dataclass(frozen=True, slots=True)
class PackBytes:
    """Pair exact region-pack bytes with their validated parsed representation."""

    raw_bytes: bytes
    parsed_pack: RegionPack

    @classmethod
    def from_bytes(cls, raw_bytes: bytes) -> PackBytes:
        """Parse exact pack bytes or raise PackMismatch for an unusable pack."""
        try:
            pack_value = json.loads(raw_bytes)
            parsed = parse_pack(pack_value)
        except (UnicodeDecodeError, json.JSONDecodeError, FundiError, TypeError) as error:
            raise CustodyError("PackMismatch") from error
        return cls(raw_bytes=raw_bytes, parsed_pack=parsed)


@dataclass(frozen=True, slots=True)
class VerifyContext:
    """Supply optional region-pack evidence and the verifier engine version."""

    pack: PackBytes | None
    engine_version: str


@dataclass(frozen=True, slots=True)
class IntegrityOnly:
    """Describe a valid signature whose decision was not re-derived."""

    reason: NotRederivedReason


@dataclass(frozen=True, slots=True)
class IntegrityAndDecision:
    """Describe a valid signature whose decision matched a supplied pack."""


Assurance: TypeAlias = IntegrityOnly | IntegrityAndDecision


@dataclass(frozen=True, slots=True)
class VerifyOutcome:
    """Represent successful verification and its explicit assurance level."""

    record: PassportRecord
    assurance: Assurance


class _Reader:
    """Read canonical big-endian fields without unchecked input indexing."""

    def __init__(self, data: bytes) -> None:
        self.data = data
        self.offset = 0

    def read(self, count: int) -> bytes:
        """Return an exact byte range or reject a truncated message."""
        end = self.offset + count
        if count < 0 or end > len(self.data):
            raise CustodyError("MalformedEnvelope")
        result = self.data[self.offset:end]
        self.offset = end
        return result

    def read_u8(self) -> int:
        """Read one unsigned byte."""
        return int.from_bytes(self.read(1), "big")

    def read_u16(self) -> int:
        """Read one unsigned 16-bit big-endian integer."""
        return int.from_bytes(self.read(2), "big")

    def read_u32(self) -> int:
        """Read one unsigned 32-bit big-endian integer."""
        return int.from_bytes(self.read(4), "big")

    def read_i64(self) -> int:
        """Read one signed two's-complement 64-bit big-endian integer."""
        return int.from_bytes(self.read(8), "big", signed=True)

    def read_string(self, maximum: int) -> str:
        """Read a length-prefixed ASCII string with an explicit size ceiling."""
        length = self.read_u8()
        if length == 0:
            raise CustodyError("InvalidCharset")
        if length > maximum:
            raise CustodyError("FieldTooLong")
        try:
            return self.read(length).decode("ascii")
        except UnicodeDecodeError as error:
            raise CustodyError("InvalidCharset") from error


def _validate_record(record: PassportRecord) -> None:
    """Validate every record invariant before serialization or signing."""
    _validate_record_strings(record)
    _validate_record_numbers(record)
    _validate_record_codes(record)


def _validate_record_strings(record: PassportRecord) -> None:
    """Validate field widths before checking their ASCII alphabets."""
    if len(record.engine_version) > 32 or len(record.pack_version) > 32:
        raise CustodyError("FieldTooLong")
    if len(record.class_id) > 64:
        raise CustodyError("FieldTooLong")
    if not VERSION_PATTERN.fullmatch(record.engine_version):
        raise CustodyError("InvalidCharset")
    if not REGION_PATTERN.fullmatch(record.region):
        raise CustodyError("InvalidCharset")
    if not VERSION_PATTERN.fullmatch(record.pack_version):
        raise CustodyError("InvalidCharset")
    if not CLASS_PATTERN.fullmatch(record.class_id):
        raise CustodyError("InvalidCharset")
    if not CURRENCY_PATTERN.fullmatch(record.currency):
        raise CustodyError("InvalidCharset")


def _validate_record_numbers(record: PassportRecord) -> None:
    """Validate byte widths, score bounds, and non-negative monetary values."""
    if len(record.signer_public_key) != PUBLIC_KEY_BYTES:
        raise CustodyError("ValueOutOfRange")
    if len(record.pack_digest) != DIGEST_BYTES:
        raise CustodyError("ValueOutOfRange")
    if not 0 <= record.issued_day <= U32_MAX:
        raise CustodyError("ValueOutOfRange")
    if not 0 <= record.confidence_bp <= BASIS_POINTS_MAX:
        raise CustodyError("ValueOutOfRange")
    if record.swollen_battery_bp is not None:
        if not 0 <= record.swollen_battery_bp <= BASIS_POINTS_MAX:
            raise CustodyError("ValueOutOfRange")
    if record.value_minor < 0:
        raise CustodyError("NegativeValue")
    if record.value_minor > I64_MAX:
        raise CustodyError("ValueOutOfRange")


def _validate_record_codes(record: PassportRecord) -> None:
    """Reject enum values outside the append-only format-v1 registries."""
    if record.condition not in _CONDITION_TO_CODE:
        raise CustodyError("UnknownEnumCode")
    if record.disposition not in _DISPOSITION_TO_CODE:
        raise CustodyError("UnknownEnumCode")
    if record.reason not in _REASON_TO_CODE:
        raise CustodyError("UnknownEnumCode")
    if len(record.hazards) > MAX_HAZARDS:
        raise CustodyError("ValueOutOfRange")
    if any(not isinstance(item, HazardCode) for item in record.hazards):
        raise CustodyError("UnknownEnumCode")
    codes = [_HAZARD_TO_CODE.get(item) for item in record.hazards]
    if any(code is None for code in codes):
        raise CustodyError("UnknownEnumCode")
    numeric_codes = cast(list[int], codes)
    if numeric_codes != sorted(set(numeric_codes)):
        raise CustodyError("HazardsNotCanonical")


def _record_from_inputs(inputs: RecordInputs, public_key: bytes) -> PassportRecord:
    """Construct the only signable representation from caller inputs."""
    return PassportRecord(
        signer_public_key=public_key,
        engine_version=inputs.engine_version,
        region=inputs.region,
        pack_version=inputs.pack_version,
        pack_digest=inputs.pack_digest,
        issued_day=inputs.issued_day,
        class_id=inputs.class_id,
        condition=inputs.condition,
        confidence_bp=inputs.confidence_bp,
        swollen_battery_bp=inputs.swollen_battery_bp,
        disposition=inputs.disposition,
        value_minor=inputs.value_minor,
        currency=inputs.currency,
        hazards=inputs.hazards,
        reason=inputs.reason,
    )


def public_key_from_seed(seed: bytes) -> bytes:
    """Derive a raw Ed25519 public key from a caller-provided 32-byte seed."""
    _validate_seed(seed)
    private_key = Ed25519PrivateKey.from_private_bytes(seed)
    return private_key.public_key().public_bytes(
        serialization.Encoding.Raw, serialization.PublicFormat.Raw
    )


def _validate_seed(seed: bytes) -> None:
    """Reject caller seeds that do not have the exact Ed25519 seed width."""
    if len(seed) != SEED_BYTES:
        raise CustodyError("ValueOutOfRange")


def _encode_string(output: bytearray, value: str) -> None:
    """Append one canonical one-byte-length-prefixed ASCII string."""
    encoded = value.encode("ascii")
    if not 1 <= len(encoded) <= 64:
        raise CustodyError("FieldTooLong")
    output.append(len(encoded))
    output.extend(encoded)


def encode_message(record: PassportRecord) -> bytes:
    """Encode a validated record in the exact format-v1 canonical order."""
    _validate_record(record)
    output = bytearray(DOMAIN_TAG)
    output.extend(record.signer_public_key)
    _encode_string(output, record.engine_version)
    output.extend(record.region.encode("ascii"))
    _encode_string(output, record.pack_version)
    output.extend(record.pack_digest)
    output.extend(record.issued_day.to_bytes(4, "big"))
    _encode_string(output, record.class_id)
    output.append(_CONDITION_TO_CODE[record.condition])
    output.extend(record.confidence_bp.to_bytes(2, "big"))
    output.append(0 if record.swollen_battery_bp is None else 1)
    if record.swollen_battery_bp is not None:
        output.extend(record.swollen_battery_bp.to_bytes(2, "big"))
    _encode_decision_fields(output, record)
    if len(output) + SIGNATURE_BYTES > MAX_ENVELOPE_BYTES:
        raise CustodyError("FieldTooLong")
    return bytes(output)


def _encode_decision_fields(output: bytearray, record: PassportRecord) -> None:
    """Append decision enums, non-negative value, currency, and hazards."""
    output.append(_DISPOSITION_TO_CODE[record.disposition])
    output.extend(record.value_minor.to_bytes(8, "big", signed=True))
    output.extend(record.currency.encode("ascii"))
    output.append(len(record.hazards))
    output.extend(_HAZARD_TO_CODE[item] for item in record.hazards)
    output.append(_REASON_TO_CODE[record.reason])


def _decode_enum(code: int, registry: dict[int, StrEnum]) -> StrEnum:
    """Resolve a nonzero wire code without falling back to a default enum."""
    try:
        return registry[code]
    except KeyError as error:
        raise CustodyError("UnknownEnumCode") from error


def _decode_hazards(reader: _Reader) -> tuple[HazardCode, ...]:
    """Decode and enforce sorted, unique hazard codes."""
    count = reader.read_u8()
    if count > MAX_HAZARDS:
        raise CustodyError("ValueOutOfRange")
    values = tuple(_decode_enum(reader.read_u8(), _CODE_TO_HAZARD) for _ in range(count))
    codes = [_HAZARD_TO_CODE[cast(HazardCode, item)] for item in values]
    if codes != sorted(set(codes)):
        raise CustodyError("HazardsNotCanonical")
    return cast(tuple[HazardCode, ...], values)


def _decode_decisions(reader: _Reader) -> tuple[Disposition, int, str, tuple[HazardCode, ...], ReasonCode]:
    """Decode decision codes and fields after structural request input."""
    disposition = cast(Disposition, _decode_enum(reader.read_u8(), _CODE_TO_DISPOSITION))
    value_minor = reader.read_i64()
    if value_minor < 0:
        raise CustodyError("NegativeValue")
    currency_bytes = reader.read(3)
    try:
        currency = currency_bytes.decode("ascii")
    except UnicodeDecodeError as error:
        raise CustodyError("InvalidCharset") from error
    if not CURRENCY_PATTERN.fullmatch(currency):
        raise CustodyError("InvalidCharset")
    hazards = _decode_hazards(reader)
    reason = cast(ReasonCode, _decode_enum(reader.read_u8(), _CODE_TO_REASON))
    return disposition, value_minor, currency, hazards, reason


def decode_message(message: bytes) -> PassportRecord:
    """Strictly decode a message and reject every non-canonical representation."""
    if len(message) < MIN_MESSAGE_BYTES or len(message) + SIGNATURE_BYTES > MAX_ENVELOPE_BYTES:
        raise CustodyError("MalformedEnvelope")
    reader = _Reader(message)
    domain = reader.read(len(DOMAIN_TAG))
    if domain.startswith(DOMAIN_PREFIX) and domain != DOMAIN_TAG:
        raise CustodyError("UnsupportedVersion")
    if domain != DOMAIN_TAG:
        raise CustodyError("MalformedEnvelope")
    record = _decode_record_fields(reader)
    if reader.offset != len(message):
        raise CustodyError("TrailingBytes")
    if encode_message(record) != message:
        raise CustodyError("NonCanonical")
    return record


def _decode_record_fields(reader: _Reader) -> PassportRecord:
    """Decode every field after the domain tag using bounded readers."""
    public_key = reader.read(PUBLIC_KEY_BYTES)
    engine_version = reader.read_string(32)
    region = _decode_region(reader)
    pack_version = reader.read_string(32)
    pack_digest = reader.read(DIGEST_BYTES)
    issued_day = reader.read_u32()
    class_id = reader.read_string(64)
    condition = cast(Condition, _decode_enum(reader.read_u8(), _CODE_TO_CONDITION))
    confidence_bp = reader.read_u16()
    _validate_basis_points(confidence_bp)
    swollen_battery_bp = _decode_optional_score(reader)
    fields = _decode_decisions(reader)
    return PassportRecord(
        signer_public_key=public_key,
        engine_version=engine_version,
        region=region,
        pack_version=pack_version,
        pack_digest=pack_digest,
        issued_day=issued_day,
        class_id=class_id,
        condition=condition,
        confidence_bp=confidence_bp,
        swollen_battery_bp=swollen_battery_bp,
        disposition=fields[0],
        value_minor=fields[1],
        currency=fields[2],
        hazards=fields[3],
        reason=fields[4],
    )


def _decode_region(reader: _Reader) -> str:
    """Decode the fixed two-byte uppercase ASCII region identifier."""
    try:
        region = reader.read(2).decode("ascii")
    except UnicodeDecodeError as error:
        raise CustodyError("InvalidCharset") from error
    if not REGION_PATTERN.fullmatch(region):
        raise CustodyError("InvalidCharset")
    return region


def _validate_basis_points(value: int) -> None:
    """Reject protocol scores outside the inclusive 0..=10000 range."""
    if value > BASIS_POINTS_MAX:
        raise CustodyError("ValueOutOfRange")


def _decode_optional_score(reader: _Reader) -> int | None:
    """Decode the strict optional swelling-score flag and value."""
    flag = reader.read_u8()
    if flag == 0:
        return None
    if flag != 1:
        raise CustodyError("InvalidFlag")
    value = reader.read_u16()
    _validate_basis_points(value)
    return value


def _encode_envelope(message: bytes, signature: bytes) -> str:
    """Return the protocol text form with unpadded URL-safe Base64."""
    envelope = message + signature
    if len(envelope) > MAX_ENVELOPE_BYTES:
        raise CustodyError("FieldTooLong")
    encoded = base64.urlsafe_b64encode(envelope).decode("ascii").rstrip("=")
    return TEXT_PREFIX + encoded


def issue(inputs: RecordInputs, seed: bytes) -> str:
    """Sign the canonical record with a caller-supplied Ed25519 seed."""
    _validate_seed(seed)
    private_key = Ed25519PrivateKey.from_private_bytes(seed)
    public_key = private_key.public_key().public_bytes(
        serialization.Encoding.Raw, serialization.PublicFormat.Raw
    )
    record = _record_from_inputs(inputs, public_key)
    message = encode_message(record)
    return _encode_envelope(message, private_key.sign(message))


def _decode_envelope(text: str) -> tuple[bytes, bytes]:
    """Enforce the text cap and strict unpadded Base64URL before parsing."""
    if len(text) > MAX_TEXT_BYTES or not text.startswith(TEXT_PREFIX):
        raise CustodyError("MalformedEnvelope")
    encoded = text[len(TEXT_PREFIX):]
    if not BASE64URL_PATTERN.fullmatch(encoded) or len(encoded) % 4 == 1:
        raise CustodyError("MalformedEnvelope")
    try:
        padded = encoded + "=" * ((4 - len(encoded) % 4) % 4)
        envelope = base64.b64decode(padded, altchars=b"-_", validate=True)
    except (ValueError, binascii.Error) as error:
        raise CustodyError("MalformedEnvelope") from error
    if base64.urlsafe_b64encode(envelope).decode("ascii").rstrip("=") != encoded:
        raise CustodyError("MalformedEnvelope")
    if not MIN_ENVELOPE_BYTES <= len(envelope) <= MAX_ENVELOPE_BYTES:
        raise CustodyError("MalformedEnvelope")
    return envelope[:-SIGNATURE_BYTES], envelope[-SIGNATURE_BYTES:]


def _verify_signature(record: PassportRecord, message: bytes, signature: bytes) -> None:
    """Strictly verify the detached Ed25519 signature or fail closed."""
    try:
        public_key = Ed25519PublicKey.from_public_bytes(record.signer_public_key)
        public_key.verify(signature, message)
    except (InvalidSignature, ValueError) as error:
        raise CustodyError("BadSignature") from error


def _verify_pack(record: PassportRecord, context: VerifyContext) -> Assurance:
    """Apply level-2 pack identity, digest, engine, and decision checks."""
    pack_bytes = context.pack
    if pack_bytes is None:
        return IntegrityOnly(NotRederivedReason.PACK_NOT_AVAILABLE)
    pack = pack_bytes.parsed_pack
    if pack.region != record.region or str(pack.version) != record.pack_version:
        return IntegrityOnly(NotRederivedReason.PACK_NOT_AVAILABLE)
    if hashlib.sha256(pack_bytes.raw_bytes).digest() != record.pack_digest:
        raise CustodyError("PackMismatch")
    if record.engine_version != context.engine_version:
        return IntegrityOnly(NotRederivedReason.ENGINE_VERSION_DIFFERS)
    _recompute_and_compare(record, pack)
    return IntegrityAndDecision()


def _recompute_and_compare(record: PassportRecord, pack: RegionPack) -> None:
    """Re-run the decision engine without location and compare signed fields."""
    request = AssessRequest(
        class_id=record.class_id,
        confidence_bp=ConfidenceBp(record.confidence_bp),
        swollen_battery_bp=(
            None if record.swollen_battery_bp is None else ConfidenceBp(record.swollen_battery_bp)
        ),
        condition=record.condition,
        location=None,
    )
    passport = assess_typed(request, pack)
    if not _decision_fields_match(record, passport):
        raise CustodyError("RecomputeMismatch")


def _decision_fields_match(record: PassportRecord, passport: dict[str, object]) -> bool:
    """Compare only disposition, value, currency, hazards, and reason."""
    return (
        passport.get("disposition") == record.disposition.value
        and passport.get("value_minor") == record.value_minor
        and passport.get("currency") == record.currency
        and passport.get("hazards") == [item.value for item in record.hazards]
        and passport.get("reason") == record.reason.value
    )


def verify(text: str, context: VerifyContext) -> VerifyOutcome:
    """Verify a signed passport and optionally re-derive its decision offline."""
    message, signature = _decode_envelope(text)
    record = decode_message(message)
    _verify_signature(record, message, signature)
    return VerifyOutcome(record=record, assurance=_verify_pack(record, context))


_CONDITION_TO_CODE = {
    Condition.POWERS_ON: 1,
    Condition.MINOR_FAULT: 2,
    Condition.DEAD: 3,
    Condition.DAMAGED: 4,
}
_DISPOSITION_TO_CODE = {
    Disposition.REPAIR: 1,
    Disposition.HARVEST_PARTS: 2,
    Disposition.METAL_RECOVERY: 3,
    Disposition.HAZARDOUS: 4,
    Disposition.NEED_MORE_PHOTOS: 5,
}
_HAZARD_TO_CODE = {HazardCode.SWOLLEN_LITHIUM_BATTERY: 1}
_REASON_TO_CODE = {
    ReasonCode.BATTERY_SWELLING: 1,
    ReasonCode.REGIONAL_HAZARD_CLASS: 2,
    ReasonCode.LOW_CONFIDENCE: 3,
    ReasonCode.UNKNOWN_CLASS: 4,
    ReasonCode.REPAIR_BEATS_PARTS: 5,
    ReasonCode.PARTS_BEAT_SCRAP: 6,
    ReasonCode.SAFE_METAL_RECOVERY: 7,
}
_CODE_TO_CONDITION = {value: key for key, value in _CONDITION_TO_CODE.items()}
_CODE_TO_DISPOSITION = {value: key for key, value in _DISPOSITION_TO_CODE.items()}
_CODE_TO_HAZARD = {value: key for key, value in _HAZARD_TO_CODE.items()}
_CODE_TO_REASON = {value: key for key, value in _REASON_TO_CODE.items()}
