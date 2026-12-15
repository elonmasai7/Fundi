"""Implement the ordered, deterministic Fundi disposition decision rules."""

from __future__ import annotations

from typing import assert_never

from .errors import FundiError
from .geo import haversine_meters
from .models import (
    AssessRequest,
    ConfidenceBp,
    Condition,
    Coordinates,
    Destination,
    Disposition,
    MinorUnits,
    Meters,
    Partner,
    PartnerKind,
    Price,
    RegionPack,
)
from .validation import BASIS_POINTS_MAX, MONEY_MAX, parse_pack, parse_request

ENGINE_VERSION = "1.0.0"
BASIS_POINTS = BASIS_POINTS_MAX
MAX_DESTINATIONS = 3


def _round_half_up(base_minor: MinorUnits, confidence_bp: ConfidenceBp) -> MinorUnits:
    numerator = base_minor * confidence_bp
    return MinorUnits((numerator + BASIS_POINTS // 2) // BASIS_POINTS)


def _matching_kinds(disposition: Disposition) -> frozenset[PartnerKind]:
    match disposition:
        case Disposition.REPAIR:
            return frozenset({PartnerKind.REPAIR, PartnerKind.REFURBISH})
        case Disposition.HARVEST_PARTS:
            return frozenset({PartnerKind.REFURBISH, PartnerKind.REPAIR})
        case Disposition.METAL_RECOVERY:
            return frozenset({PartnerKind.RECYCLER})
        case Disposition.HAZARDOUS:
            return frozenset({PartnerKind.HAZARDOUS})
        case Disposition.NEED_MORE_PHOTOS:
            return frozenset()
        case unreachable:
            assert_never(unreachable)


def _destinations(
    request: AssessRequest, pack: RegionPack, disposition: Disposition
) -> list[Destination]:
    kinds = _matching_kinds(disposition)
    partners = [
        partner for partner in pack.partners
        if request.class_id in partner.accepts and partner.kind in kinds
    ]
    if request.location is None:
        partners.sort(key=lambda item: item.id)
        return [Destination(item.id, Meters(0)) for item in partners[:MAX_DESTINATIONS]]
    origin = request.location
    ranked = [
        (haversine_meters(origin, Coordinates(partner.lat, partner.lng)), partner.id)
        for partner in partners
    ]
    ranked.sort(key=lambda item: (item[0], item[1]))
    return [Destination(partner_id, distance) for distance, partner_id in ranked[:MAX_DESTINATIONS]]


def _passport(
    disposition: Disposition,
    value_minor: MinorUnits,
    pack: RegionPack,
    hazards: list[str],
    reason: str,
    destinations: list[Destination],
) -> dict[str, object]:
    return {
        "disposition": disposition.value,
        "value_minor": value_minor,
        "currency": pack.currency,
        "hazards": hazards,
        "reason": reason,
        "destinations": [
            {"partner_id": item.partner_id, "distance_m": item.distance_m}
            for item in destinations
        ],
        "engine_version": ENGINE_VERSION,
    }


def _early_disposition(
    request: AssessRequest, pack: RegionPack
) -> dict[str, object] | None:
    if request.swollen_battery_bp is not None and request.swollen_battery_bp >= pack.rules.swell_threshold_bp:
        return _passport(
            Disposition.HAZARDOUS, MinorUnits(0), pack, ["SwollenLithiumBattery"],
            "BatterySwelling", _destinations(request, pack, Disposition.HAZARDOUS),
        )
    if request.class_id in pack.rules.extra_hazard_classes:
        return _passport(
            Disposition.HAZARDOUS, MinorUnits(0), pack, [], "RegionalHazardClass",
            _destinations(request, pack, Disposition.HAZARDOUS),
        )
    if request.confidence_bp < pack.rules.min_confidence_bp:
        return _passport(
            Disposition.NEED_MORE_PHOTOS, MinorUnits(0), pack, [], "LowConfidence", [],
        )
    return None


def _condition_decision(
    request: AssessRequest, price: Price, pack: RegionPack
) -> tuple[Disposition, MinorUnits, str]:
    match request.condition:
        case Condition.POWERS_ON | Condition.MINOR_FAULT:
            disposition = Disposition.REPAIR
            repair_value = price.resale_minor * pack.rules.repair_value_factor_bp // BASIS_POINTS
            base = MinorUnits(repair_value)
            reason = "RepairBeatsParts"
        case Condition.DEAD:
            disposition, base, reason = Disposition.HARVEST_PARTS, price.parts_minor, "PartsBeatScrap"
        case Condition.DAMAGED:
            disposition, base, reason = Disposition.METAL_RECOVERY, price.scrap_minor, "SafeMetalRecovery"
        case unreachable:
            assert_never(unreachable)
    return disposition, base, reason


def assess_typed(request: AssessRequest, pack: RegionPack) -> dict[str, object]:
    """Apply the spec's first-match rules to already validated domain objects.

    Inputs:
        request: Validated assessment data.
        pack: Validated versioned region data.
    Outputs:
        A JSON-compatible disposition passport.
    Errors:
        Raises ``FundiError`` if a computed value exceeds signed 64-bit money.
    Invariants:
        Safety rules precede confidence, classification, value, and routing.
    """
    early = _early_disposition(request, pack)
    if early is not None:
        return early
    prices = {item.class_id: item for item in pack.prices}
    price = prices.get(request.class_id)
    if price is None:
        return _passport(
            Disposition.METAL_RECOVERY, MinorUnits(0), pack, [], "UnknownClass",
            _destinations(request, pack, Disposition.METAL_RECOVERY),
        )
    disposition, base, reason = _condition_decision(request, price, pack)
    value = _round_half_up(base, request.confidence_bp)
    if value > MONEY_MAX:
        raise FundiError("value_overflow")
    return _passport(
        disposition, value, pack, [], reason,
        _destinations(request, pack, disposition),
    )


def assess(request_raw: object, pack_raw: object) -> dict[str, object]:
    """Validate external JSON-like values and produce a disposition passport.

    Inputs:
        request_raw: Mapping matching ``AssessRequest`` JSON fields.
        pack_raw: Mapping matching the versioned region-pack schema.
    Outputs:
        A passport mapping or a stable ``{"error": code}`` mapping.
    Errors:
        Domain validation errors are returned as typed machine-readable codes.
    Invariants:
        No I/O, network access, region constants, or mutable global state.
    """
    try:
        request = parse_request(request_raw)
        pack = parse_pack(pack_raw)
        return assess_typed(request, pack)
    except FundiError as exc:
        return exc.as_dict()
