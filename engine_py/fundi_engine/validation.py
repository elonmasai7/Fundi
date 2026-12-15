"""Validate untrusted assessment requests and regional pack structures."""

from __future__ import annotations

import math
import re
from collections.abc import Mapping
from typing import Any

from .errors import FundiError
from .models import (
    AssessRequest,
    ConfidenceBp,
    Condition,
    Coordinates,
    Partner,
    PartnerKind,
    Price,
    MinorUnits,
    RegionPack,
    Rules,
)

BASIS_POINTS_MAX = 10_000
MONEY_MAX = 9_223_372_036_854_775_807
_CURRENCY_RE = re.compile(r"^[A-Z]{3}$")
_LOCALE_RE = re.compile(r"^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$")
_REGION_RE = re.compile(r"^[A-Z0-9_-]{2,16}$")


def _object(value: Any, code: str) -> Mapping[str, Any]:
    if not isinstance(value, Mapping):
        raise FundiError(code)
    return value


def _integer(value: Any, code: str, minimum: int = 0, maximum: int = MONEY_MAX) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not minimum <= value <= maximum:
        raise FundiError(code)
    return value


def _string(value: Any, code: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise FundiError(code)
    return value


def _coordinate(value: Any, low: float, high: float, code: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (float, int)):
        raise FundiError(code)
    result = float(value)
    if not math.isfinite(result) or not low <= result <= high:
        raise FundiError(code)
    return result


def parse_request(raw: Any) -> AssessRequest:
    """Validate and convert an external mapping into an immutable request.

    Inputs:
        raw: JSON-compatible assessment request mapping.
    Outputs:
        A typed ``AssessRequest`` with validated units and enums.
    Errors:
        Raises ``FundiError`` with a stable code for every invalid field.
    Invariants:
        Confidence scores are basis points in the closed interval 0..=10000.
    """
    obj = _object(raw, "invalid_request")
    class_id = _string(obj.get("class_id"), "invalid_class_id")
    confidence = _integer(obj.get("confidence_bp"), "confidence_out_of_range", 0, BASIS_POINTS_MAX)
    swollen_raw = obj.get("swollen_battery_bp")
    swollen = None if swollen_raw is None else _integer(
        swollen_raw, "swollen_battery_out_of_range", 0, BASIS_POINTS_MAX
    )
    try:
        condition = Condition(_string(obj.get("condition"), "invalid_condition"))
    except ValueError as exc:
        raise FundiError("invalid_condition") from exc
    location_raw = obj.get("location")
    location = None
    if location_raw is not None:
        loc = _object(location_raw, "invalid_location")
        lat = _coordinate(loc.get("lat"), -90.0, 90.0, "invalid_location")
        lng = _coordinate(loc.get("lng"), -180.0, 180.0, "invalid_location")
        location = Coordinates(lat=lat, lng=lng)
    typed_swollen = None if swollen is None else ConfidenceBp(swollen)
    return AssessRequest(class_id, ConfidenceBp(confidence), typed_swollen, condition, location)


def _parse_price(raw: Any) -> Price:
    obj = _object(raw, "invalid_pack_price")
    class_id = _string(obj.get("class_id"), "invalid_pack_price")
    return Price(
        class_id,
        MinorUnits(_integer(obj.get("resale_minor"), "negative_price")),
        MinorUnits(_integer(obj.get("parts_minor"), "negative_price")),
        MinorUnits(_integer(obj.get("scrap_minor"), "negative_price")),
    )


def _parse_partner(raw: Any) -> Partner:
    obj = _object(raw, "invalid_pack_partner")
    partner_id = _string(obj.get("id"), "invalid_partner_id")
    name = _string(obj.get("name"), "invalid_partner_name")
    try:
        kind = PartnerKind(_string(obj.get("kind"), "invalid_partner_kind"))
    except ValueError as exc:
        raise FundiError("invalid_partner_kind") from exc
    lat = _coordinate(obj.get("lat"), -90.0, 90.0, "invalid_partner_coordinates")
    lng = _coordinate(obj.get("lng"), -180.0, 180.0, "invalid_partner_coordinates")
    accepts_raw = obj.get("accepts")
    if not isinstance(accepts_raw, list) or any(
        not isinstance(item, str) or not item.strip() for item in accepts_raw
    ):
        raise FundiError("invalid_partner_accepts")
    if len(set(accepts_raw)) != len(accepts_raw):
        raise FundiError("duplicate_partner_class")
    return Partner(partner_id, name, kind, lat, lng, tuple(accepts_raw))


def _parse_pack_prices(raw: Any) -> tuple[Price, ...]:
    if not isinstance(raw, list):
        raise FundiError("invalid_pack_collections")
    prices = tuple(_parse_price(item) for item in raw)
    identifiers = [item.class_id for item in prices]
    if len(set(identifiers)) != len(identifiers):
        raise FundiError("duplicate_price_class")
    return prices


def _parse_pack_partners(raw: Any) -> tuple[Partner, ...]:
    if not isinstance(raw, list):
        raise FundiError("invalid_pack_collections")
    partners = tuple(_parse_partner(item) for item in raw)
    identifiers = [item.id for item in partners]
    if len(set(identifiers)) != len(identifiers):
        raise FundiError("duplicate_partner_id")
    return partners


def _parse_pack_rules(raw: Any) -> Rules:
    rules_raw = _object(raw, "invalid_pack_rules")
    min_confidence = _integer(
        rules_raw.get("min_confidence_bp"), "basis_points_out_of_range", 0, BASIS_POINTS_MAX
    )
    swell_threshold = _integer(
        rules_raw.get("swell_threshold_bp"), "basis_points_out_of_range", 0, BASIS_POINTS_MAX
    )
    repair_factor = _integer(
        rules_raw.get("repair_value_factor_bp"), "basis_points_out_of_range", 0, BASIS_POINTS_MAX
    )
    hazards = rules_raw.get("extra_hazard_classes")
    if not isinstance(hazards, list) or any(not isinstance(item, str) or not item.strip() for item in hazards):
        raise FundiError("invalid_hazard_classes")
    if len(set(hazards)) != len(hazards):
        raise FundiError("duplicate_hazard_class")
    return Rules(
        ConfidenceBp(min_confidence),
        ConfidenceBp(swell_threshold),
        ConfidenceBp(repair_factor),
        tuple(hazards),
    )


def parse_pack(raw: Any) -> RegionPack:
    """Validate region metadata, prices, partners, and semantic invariants.

    Inputs:
        raw: JSON-compatible region-pack mapping.
    Outputs:
        A typed ``RegionPack`` safe for decision logic.
    Errors:
        Raises ``FundiError`` for schema-shaped or semantic invalidity.
    Invariants:
        Identifiers are unique; all money and basis-point values are bounded.
    """
    obj = _object(raw, "invalid_pack")
    region = _string(obj.get("region"), "invalid_pack_region")
    if not _REGION_RE.fullmatch(region):
        raise FundiError("invalid_pack_region")
    version = _integer(obj.get("version"), "invalid_pack_version", 1, MONEY_MAX)
    currency = _string(obj.get("currency"), "invalid_currency")
    if not _CURRENCY_RE.fullmatch(currency):
        raise FundiError("invalid_currency")
    locale = _string(obj.get("locale"), "invalid_locale")
    if not _LOCALE_RE.fullmatch(locale):
        raise FundiError("invalid_locale")
    data_status = obj.get("data_status")
    if data_status not in ("illustrative", "verified"):
        raise FundiError("invalid_data_status")
    prices = _parse_pack_prices(obj.get("prices"))
    partners = _parse_pack_partners(obj.get("partners"))
    rules = _parse_pack_rules(obj.get("rules"))
    return RegionPack(region, version, currency, locale, data_status, prices, partners, rules)
