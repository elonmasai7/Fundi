"""Immutable domain types shared by the Python decision-engine modules."""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from typing import NewType

ConfidenceBp = NewType("ConfidenceBp", int)
MinorUnits = NewType("MinorUnits", int)
Meters = NewType("Meters", int)


class Condition(StrEnum):
    """Describe the observed operating condition of a device."""

    POWERS_ON = "PowersOn"
    MINOR_FAULT = "MinorFault"
    DEAD = "Dead"
    DAMAGED = "Damaged"


class PartnerKind(StrEnum):
    """Represent the service a destination partner provides."""

    REPAIR = "Repair"
    REFURBISH = "Refurbish"
    RECYCLER = "Recycler"
    HAZARDOUS = "Hazardous"


class Disposition(StrEnum):
    """Represent the recommended end-of-life path."""

    REPAIR = "Repair"
    HARVEST_PARTS = "HarvestParts"
    METAL_RECOVERY = "MetalRecovery"
    HAZARDOUS = "Hazardous"
    NEED_MORE_PHOTOS = "NeedMorePhotos"


@dataclass(frozen=True, slots=True)
class Coordinates:
    """Store validated latitude and longitude in decimal degrees."""

    lat: float
    lng: float


@dataclass(frozen=True, slots=True)
class AssessRequest:
    """Represent a validated device assessment request."""

    class_id: str
    confidence_bp: ConfidenceBp
    swollen_battery_bp: ConfidenceBp | None
    condition: Condition
    location: Coordinates | None


@dataclass(frozen=True, slots=True)
class Price:
    """Store region-specific device values in integer minor currency units."""

    class_id: str
    resale_minor: MinorUnits
    parts_minor: MinorUnits
    scrap_minor: MinorUnits


@dataclass(frozen=True, slots=True)
class Partner:
    """Describe a destination and the device classes it accepts."""

    id: str
    name: str
    kind: PartnerKind
    lat: float
    lng: float
    accepts: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class Rules:
    """Hold all region-dependent thresholds and hazard classes."""

    min_confidence_bp: ConfidenceBp
    swell_threshold_bp: ConfidenceBp
    repair_value_factor_bp: ConfidenceBp
    extra_hazard_classes: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class RegionPack:
    """Represent a fully validated, versioned regional configuration."""

    region: str
    version: int
    currency: str
    locale: str
    data_status: str
    prices: tuple[Price, ...]
    partners: tuple[Partner, ...]
    rules: Rules


@dataclass(frozen=True, slots=True)
class Destination:
    """Pair a partner identifier with an integer distance in meters."""

    partner_id: str
    distance_m: Meters
