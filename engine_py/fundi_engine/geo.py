"""Pure geospatial distance calculations for destination ranking."""

from __future__ import annotations

import math

from .models import Coordinates, Meters

EARTH_RADIUS_METERS = 6_371_008.8


def haversine_meters(start: Coordinates, end: Coordinates) -> Meters:
    """Return the great-circle distance rounded to the nearest meter.

    Inputs:
        start: Validated origin in decimal degrees.
        end: Validated destination in decimal degrees.
    Outputs:
        Non-negative distance rounded half-up to whole meters.
    Errors:
        No errors for validated coordinates.
    Invariants:
        Uses the mean Earth radius specified by the engine contract.
    """
    lat1 = math.radians(start.lat)
    lat2 = math.radians(end.lat)
    delta_lat = lat2 - lat1
    delta_lng = math.radians(end.lng - start.lng)
    hav = math.sin(delta_lat / 2.0) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(delta_lng / 2.0) ** 2
    central_angle = 2.0 * math.asin(math.sqrt(min(1.0, max(0.0, hav))))
    return Meters(math.floor(EARTH_RADIUS_METERS * central_angle + 0.5))
