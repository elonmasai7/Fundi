"""Strict Pydantic request and response models for the Fundi HTTP boundary."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictInt, StrictStr


class StrictModel(BaseModel):
    """Reject coercion and unexpected fields at the external API boundary."""

    model_config = ConfigDict(strict=True, extra="forbid")


class LocationModel(StrictModel):
    """Represent optional WGS84 coordinates submitted by the browser."""

    lat: float = Field(ge=-90.0, le=90.0, allow_inf_nan=False)
    lng: float = Field(ge=-180.0, le=180.0, allow_inf_nan=False)


class AssessRequestModel(StrictModel):
    """Validate the machine-readable request accepted by the Python engine."""

    class_id: StrictStr = Field(min_length=1)
    confidence_bp: StrictInt = Field(ge=0, le=10_000)
    swollen_battery_bp: StrictInt | None = Field(default=None, ge=0, le=10_000)
    condition: Literal["PowersOn", "MinorFault", "Dead", "Damaged"]
    location: LocationModel | None = None


class AssessBody(StrictModel):
    """Bind a region identifier to a validated assessment request."""

    region: StrictStr = Field(min_length=2, max_length=16)
    request: AssessRequestModel


class ProblemDetails(BaseModel):
    """RFC 7807 problem response with a stable engine error code."""

    type: str
    title: str
    status: int
    detail: str
    instance: str | None = None
