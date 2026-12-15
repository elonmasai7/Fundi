//! Ordered first-match disposition rules and compatible-destination selection.

use crate::error::EngineError;
use crate::geo::haversine_meters;
use crate::pack::valid_coordinates;
use crate::types::{
    AssessRequest, Condition, Coordinates, Destination, Disposition, HazardCode,
    MinorUnits, Meters, PartnerKind, Passport, Price, ReasonCode, RegionPack,
};
use crate::value::{confidence_adjusted_value, repair_base_minor, BASIS_POINTS_U16};

/// Maximum number of destinations included in a disposition passport.
pub const MAX_DESTINATIONS: usize = 3;
/// Semantic version returned by this decision-engine implementation.
pub const ENGINE_VERSION: &str = "1.0.0";

/// Assess a validated request against a validated regional pack.
///
/// # Inputs
/// `request` contains device evidence; `pack` contains all regional rules/data.
/// # Outputs
/// Returns an exact, JSON-serializable passport.
/// # Errors
/// Returns typed validation or value-overflow errors.
pub fn assess(request: &AssessRequest, pack: &RegionPack) -> Result<Passport, EngineError> {
    validate_request(request)?;
    crate::pack::validate_pack(pack)?;
    if let Some(passport) = early_disposition(request, pack) {
        return Ok(passport);
    }
    let Some(price) = pack
        .prices
        .iter()
        .find(|price| price.class_id == request.class_id)
    else {
        return Ok(build_passport(
            request,
            pack,
            Disposition::MetalRecovery,
            MinorUnits(0),
            Vec::new(),
            ReasonCode::UnknownClass,
        ));
    };
    let (disposition, base, reason) = condition_value(request.condition, price, pack);
    let value = confidence_adjusted_value(base, request.confidence_bp)?;
    Ok(build_passport(
        request,
        pack,
        disposition,
        value,
        Vec::new(),
        reason,
    ))
}

fn early_disposition(request: &AssessRequest, pack: &RegionPack) -> Option<Passport> {
    if let Some(passport) = swollen_battery_passport(request, pack) {
        return Some(passport);
    }
    if pack.rules.extra_hazard_classes.contains(&request.class_id) {
        return Some(build_passport(
            request,
            pack,
            Disposition::Hazardous,
            MinorUnits(0),
            Vec::new(),
            ReasonCode::RegionalHazardClass,
        ));
    }
    if request.confidence_bp.0 < pack.rules.min_confidence_bp.0 {
        return Some(build_passport(
            request,
            pack,
            Disposition::NeedMorePhotos,
            MinorUnits(0),
            Vec::new(),
            ReasonCode::LowConfidence,
        ));
    }
    None
}

fn condition_value(
    condition: Condition,
    price: &Price,
    pack: &RegionPack,
) -> (Disposition, MinorUnits, ReasonCode) {
    match condition {
        Condition::PowersOn | Condition::MinorFault => (
            Disposition::Repair,
            repair_base_minor(price.resale_minor, pack.rules.repair_value_factor_bp),
            ReasonCode::RepairBeatsParts,
        ),
        Condition::Dead => (
            Disposition::HarvestParts,
            price.parts_minor,
            ReasonCode::PartsBeatScrap,
        ),
        Condition::Damaged => (
            Disposition::MetalRecovery,
            price.scrap_minor,
            ReasonCode::SafeMetalRecovery,
        ),
    }
}

fn validate_request(request: &AssessRequest) -> Result<(), EngineError> {
    if request.class_id.trim().is_empty() {
        return Err(EngineError::InvalidClassId);
    }
    if request.confidence_bp.0 > BASIS_POINTS_U16 {
        return Err(EngineError::ConfidenceOutOfRange);
    }
    if request
        .swollen_battery_bp
        .is_some_and(|score| score.0 > BASIS_POINTS_U16)
    {
        return Err(EngineError::SwollenBatteryOutOfRange);
    }
    if request
        .location
        .is_some_and(|point| !valid_coordinates(point.lat, point.lng))
    {
        return Err(EngineError::InvalidLocation);
    }
    Ok(())
}

fn swollen_battery_passport(request: &AssessRequest, pack: &RegionPack) -> Option<Passport> {
    let swelling = request.swollen_battery_bp?;
    if swelling.0 < pack.rules.swell_threshold_bp.0 {
        return None;
    }
    Some(build_passport(
        request,
        pack,
        Disposition::Hazardous,
        MinorUnits(0),
        vec![HazardCode::SwollenLithiumBattery],
        ReasonCode::BatterySwelling,
    ))
}

fn build_passport(
    request: &AssessRequest,
    pack: &RegionPack,
    disposition: Disposition,
    value_minor: MinorUnits,
    hazards: Vec<HazardCode>,
    reason: ReasonCode,
) -> Passport {
    Passport {
        disposition,
        value_minor,
        currency: pack.currency.clone(),
        hazards,
        reason,
        destinations: destinations(request, pack, disposition),
        engine_version: ENGINE_VERSION.to_owned(),
    }
}

fn matching_kinds(disposition: Disposition, kind: PartnerKind) -> bool {
    match disposition {
        Disposition::Repair => matches!(kind, PartnerKind::Repair | PartnerKind::Refurbish),
        Disposition::HarvestParts => {
            matches!(kind, PartnerKind::Refurbish | PartnerKind::Repair)
        }
        Disposition::MetalRecovery => kind == PartnerKind::Recycler,
        Disposition::Hazardous => kind == PartnerKind::Hazardous,
        Disposition::NeedMorePhotos => false,
    }
}

fn destinations(
    request: &AssessRequest,
    pack: &RegionPack,
    disposition: Disposition,
) -> Vec<Destination> {
    let mut selected: Vec<Destination> = pack
        .partners
        .iter()
        .filter(|partner| partner.accepts.contains(&request.class_id))
        .filter(|partner| matching_kinds(disposition, partner.kind))
        .map(|partner| {
            let distance = request.location.map_or(Meters(0), |origin| {
                haversine_meters(
                    origin,
                    Coordinates {
                        lat: partner.lat,
                        lng: partner.lng,
                    },
                )
            });
            Destination {
                partner_id: partner.id.clone(),
                distance_m: distance,
            }
        })
        .collect();
    selected.sort_by(|left, right| {
        (left.distance_m, left.partner_id.as_str())
            .cmp(&(right.distance_m, right.partner_id.as_str()))
    });
    selected.truncate(MAX_DESTINATIONS);
    selected
}
