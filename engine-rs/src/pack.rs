//! Structural and semantic validation for versioned region packs.

use std::collections::HashSet;

use crate::error::EngineError;
use crate::types::RegionPack;
use crate::value::BASIS_POINTS_U16;

/// Validate all region-pack invariants required by the engine contract.
///
/// # Inputs
/// `pack` is a deserialized region pack from an untrusted JSON boundary.
/// # Outputs
/// Returns `Ok(())` only when all pack fields are semantically valid.
/// # Errors
/// Returns a typed `EngineError` identifying the first invalid field.
pub fn validate_pack(pack: &RegionPack) -> Result<(), EngineError> {
    validate_metadata(pack)?;
    validate_prices(pack)?;
    validate_partners(pack)?;
    validate_rules(pack)?;
    Ok(())
}

fn validate_metadata(pack: &RegionPack) -> Result<(), EngineError> {
    if !valid_region(&pack.region) {
        return Err(EngineError::InvalidPackRegion);
    }
    if pack.version == 0 {
        return Err(EngineError::InvalidPackVersion);
    }
    if !valid_currency(&pack.currency) {
        return Err(EngineError::InvalidCurrency);
    }
    if !valid_locale(&pack.locale) {
        return Err(EngineError::InvalidLocale);
    }
    if pack.data_status != "illustrative" && pack.data_status != "verified" {
        return Err(EngineError::InvalidDataStatus);
    }
    Ok(())
}

/// Check the uppercase region identifier shape used by region-pack filenames.
pub(crate) fn valid_region(region: &str) -> bool {
    (2..=16).contains(&region.len())
        && region
            .bytes()
            .all(|byte| byte.is_ascii_uppercase() || byte.is_ascii_digit() || b"_-".contains(&byte))
}

/// Check the three-letter uppercase ISO 4217 currency-code shape.
pub(crate) fn valid_currency(currency: &str) -> bool {
    currency.len() == 3 && currency.bytes().all(|byte| byte.is_ascii_uppercase())
}

/// Check a conservative BCP 47 locale-tag shape.
pub(crate) fn valid_locale(locale: &str) -> bool {
    let mut parts = locale.split('-');
    let Some(first) = parts.next() else {
        return false;
    };
    if !(2..=8).contains(&first.len()) || !first.bytes().all(|byte| byte.is_ascii_alphabetic()) {
        return false;
    }
    parts.all(|part| {
        (1..=8).contains(&part.len()) && part.bytes().all(|byte| byte.is_ascii_alphanumeric())
    })
}

fn validate_prices(pack: &RegionPack) -> Result<(), EngineError> {
    let mut identifiers = HashSet::new();
    for price in &pack.prices {
        if price.class_id.trim().is_empty() {
            return Err(EngineError::InvalidPackPrice);
        }
        if price.resale_minor.0 < 0 || price.parts_minor.0 < 0 || price.scrap_minor.0 < 0 {
            return Err(EngineError::NegativePrice);
        }
        if !identifiers.insert(price.class_id.as_str()) {
            return Err(EngineError::DuplicatePriceClass);
        }
    }
    Ok(())
}

fn validate_partners(pack: &RegionPack) -> Result<(), EngineError> {
    let mut identifiers = HashSet::new();
    for partner in &pack.partners {
        if partner.id.trim().is_empty() {
            return Err(EngineError::InvalidPartnerId);
        }
        if partner.name.trim().is_empty() {
            return Err(EngineError::InvalidPartnerName);
        }
        if !valid_coordinates(partner.lat, partner.lng) {
            return Err(EngineError::InvalidPartnerCoordinates);
        }
        if !identifiers.insert(partner.id.as_str()) {
            return Err(EngineError::DuplicatePartnerId);
        }
        validate_accepts(&partner.accepts)?;
    }
    Ok(())
}

fn validate_accepts(accepts: &[String]) -> Result<(), EngineError> {
    let mut identifiers = HashSet::new();
    for class_id in accepts {
        if class_id.trim().is_empty() {
            return Err(EngineError::InvalidPartnerAccepts);
        }
        if !identifiers.insert(class_id.as_str()) {
            return Err(EngineError::DuplicatePartnerClass);
        }
    }
    Ok(())
}

fn validate_rules(pack: &RegionPack) -> Result<(), EngineError> {
    let rules = &pack.rules;
    if rules.min_confidence_bp.0 > BASIS_POINTS_U16
        || rules.swell_threshold_bp.0 > BASIS_POINTS_U16
        || rules.repair_value_factor_bp.0 > BASIS_POINTS_U16
    {
        return Err(EngineError::BasisPointsOutOfRange);
    }
    let mut classes = HashSet::new();
    for class_id in &rules.extra_hazard_classes {
        if class_id.trim().is_empty() {
            return Err(EngineError::InvalidHazardClasses);
        }
        if !classes.insert(class_id.as_str()) {
            return Err(EngineError::DuplicateHazardClass);
        }
    }
    Ok(())
}

/// Validate a latitude-longitude pair against geographic coordinate bounds.
///
/// # Inputs
/// `lat` and `lng` are decimal degrees supplied by an untrusted caller.
/// # Outputs
/// Returns `true` only for finite coordinates within inclusive earth bounds.
/// # Errors
/// Does not return an error; malformed coordinates produce `false`.
/// # Invariants
/// Latitude is within -90..=90 and longitude is within -180..=180.
pub fn valid_coordinates(lat: f64, lng: f64) -> bool {
    lat.is_finite()
        && lng.is_finite()
        && (-90.0..=90.0).contains(&lat)
        && (-180.0..=180.0).contains(&lng)
}
