//! Cross-platform deterministic engine for Fundi disposition passports.

#![forbid(unsafe_code)]

pub mod custody;
pub mod error;
pub mod geo;
pub mod pack;
pub mod rules;
pub mod types;
pub mod value;

#[cfg(target_arch = "wasm32")]
pub mod custody_wasm;

use serde_json::{json, Value};
use wasm_bindgen::prelude::*;

use crate::error::EngineError;
use crate::value::BASIS_POINTS_U16;
use crate::types::{
    AssessRequest, Condition, ConfidenceBp, Coordinates, MinorUnits, Partner, PartnerKind,
    Price, RegionPack, Rules,
};

/// Parse, validate, and assess the `{ "request": ..., "pack": ... }` JSON shape.
///
/// # Inputs
/// `input_json` is a UTF-8 JSON document containing a request and region pack.
/// # Outputs
/// Returns serialized passport JSON or a stable `{ "error": "code" }` object.
/// # Errors
/// Invalid JSON and all typed engine errors are represented in the returned JSON.
#[wasm_bindgen]
pub fn assess_json(input_json: &str) -> String {
    match run_assessment(input_json) {
        Ok(passport) => match serde_json::to_string(&passport) {
            Ok(output) => output,
            Err(_) => "{\"error\":\"serialization_error\"}".to_owned(),
        },
        Err(error) => match serde_json::to_string(&json!({ "error": error.code() })) {
            Ok(output) => output,
            Err(_) => "{\"error\":\"serialization_error\"}".to_owned(),
        },
    }
}

fn run_assessment(input_json: &str) -> Result<crate::types::Passport, EngineError> {
    let document: Value =
        serde_json::from_str(input_json).map_err(|_| EngineError::InvalidRequest)?;
    let request_value = document
        .get("request")
        .ok_or(EngineError::InvalidRequest)?;
    let pack_value = document.get("pack").ok_or(EngineError::InvalidPack)?;
    let request = parse_request(request_value)?;
    let pack = parse_pack(pack_value)?;
    rules::assess(&request, &pack)
}

pub(crate) fn parse_request(value: &Value) -> Result<AssessRequest, EngineError> {
    let object = value.as_object().ok_or(EngineError::InvalidRequest)?;
    let class_id = object
        .get("class_id")
        .and_then(Value::as_str)
        .filter(|entry| !entry.trim().is_empty())
        .ok_or(EngineError::InvalidClassId)?;
    let confidence = object
        .get("confidence_bp")
        .and_then(Value::as_u64)
        .filter(|score| *score <= u64::from(BASIS_POINTS_U16))
        .ok_or(EngineError::ConfidenceOutOfRange)?;
    let swelling = parse_optional_basis_points(object.get("swollen_battery_bp"))?;
    let condition_text = object
        .get("condition")
        .and_then(Value::as_str)
        .ok_or(EngineError::InvalidCondition)?;
    let condition: Condition = serde_json::from_value(Value::String(condition_text.to_owned()))
        .map_err(|_| EngineError::InvalidCondition)?;
    let location = parse_optional_coordinates(object.get("location"))?;
    Ok(AssessRequest {
        class_id: class_id.to_owned(),
        confidence_bp: ConfidenceBp(confidence as u16),
        swollen_battery_bp: swelling,
        condition,
        location,
    })
}

fn parse_optional_basis_points(
    value: Option<&Value>,
) -> Result<Option<ConfidenceBp>, EngineError> {
    match value {
        None | Some(Value::Null) => Ok(None),
        Some(value) => value
            .as_u64()
            .filter(|score| *score <= u64::from(BASIS_POINTS_U16))
            .map(|score| Some(ConfidenceBp(score as u16)))
            .ok_or(EngineError::SwollenBatteryOutOfRange),
    }
}

fn parse_optional_coordinates(value: Option<&Value>) -> Result<Option<Coordinates>, EngineError> {
    match value {
        None | Some(Value::Null) => Ok(None),
        Some(value) => parse_coordinates(value).map(Some),
    }
}

fn parse_coordinates(value: &Value) -> Result<Coordinates, EngineError> {
    let object = value.as_object().ok_or(EngineError::InvalidLocation)?;
    let lat = object
        .get("lat")
        .and_then(Value::as_f64)
        .ok_or(EngineError::InvalidLocation)?;
    let lng = object
        .get("lng")
        .and_then(Value::as_f64)
        .ok_or(EngineError::InvalidLocation)?;
    if !pack::valid_coordinates(lat, lng) {
        return Err(EngineError::InvalidLocation);
    }
    Ok(Coordinates { lat, lng })
}

pub(crate) fn parse_pack(value: &Value) -> Result<RegionPack, EngineError> {
    let object = value.as_object().ok_or(EngineError::InvalidPack)?;
    let metadata = parse_pack_metadata(object)?;
    let prices = parse_price_collection(object.get("prices"))?;
    let partners = parse_partner_collection(object.get("partners"))?;
    let rules = parse_rules(object.get("rules"))?;
    let pack = RegionPack {
        region: metadata.region,
        version: metadata.version,
        currency: metadata.currency,
        locale: metadata.locale,
        data_status: metadata.data_status,
        prices,
        partners,
        rules,
    };
    pack::validate_pack(&pack)?;
    Ok(pack)
}

struct PackMetadata {
    region: String,
    version: u64,
    currency: String,
    locale: String,
    data_status: String,
}

fn parse_pack_metadata(
    object: &serde_json::Map<String, Value>,
) -> Result<PackMetadata, EngineError> {
    let region = required_string(object.get("region"), EngineError::InvalidPackRegion)?;
    if !pack::valid_region(&region) {
        return Err(EngineError::InvalidPackRegion);
    }
    let version = object
        .get("version")
        .and_then(Value::as_u64)
        .filter(|number| *number > 0 && *number <= i64::MAX as u64)
        .ok_or(EngineError::InvalidPackVersion)?;
    let currency = required_string(object.get("currency"), EngineError::InvalidCurrency)?;
    if !pack::valid_currency(&currency) {
        return Err(EngineError::InvalidCurrency);
    }
    let locale = required_string(object.get("locale"), EngineError::InvalidLocale)?;
    if !pack::valid_locale(&locale) {
        return Err(EngineError::InvalidLocale);
    }
    let data_status =
        required_string(object.get("data_status"), EngineError::InvalidDataStatus)?;
    if data_status != "illustrative" && data_status != "verified" {
        return Err(EngineError::InvalidDataStatus);
    }
    Ok(PackMetadata {
        region,
        version,
        currency,
        locale,
        data_status,
    })
}

fn parse_price_collection(value: Option<&Value>) -> Result<Vec<Price>, EngineError> {
    let values = value
        .and_then(Value::as_array)
        .ok_or(EngineError::InvalidPackCollections)?;
    let prices = values
        .iter()
        .map(parse_price)
        .collect::<Result<Vec<_>, _>>()?;
    let mut classes = std::collections::HashSet::new();
    if prices
        .iter()
        .any(|price| !classes.insert(price.class_id.as_str()))
    {
        return Err(EngineError::DuplicatePriceClass);
    }
    Ok(prices)
}

fn parse_partner_collection(value: Option<&Value>) -> Result<Vec<Partner>, EngineError> {
    let values = value
        .and_then(Value::as_array)
        .ok_or(EngineError::InvalidPackCollections)?;
    let partners = values
        .iter()
        .map(parse_partner)
        .collect::<Result<Vec<_>, _>>()?;
    let mut identifiers = std::collections::HashSet::new();
    if partners
        .iter()
        .any(|partner| !identifiers.insert(partner.id.as_str()))
    {
        return Err(EngineError::DuplicatePartnerId);
    }
    Ok(partners)
}

fn required_string(value: Option<&Value>, error: EngineError) -> Result<String, EngineError> {
    value
        .and_then(Value::as_str)
        .filter(|text| !text.trim().is_empty())
        .map(str::to_owned)
        .ok_or(error)
}

fn parse_price(value: &Value) -> Result<Price, EngineError> {
    let object = value.as_object().ok_or(EngineError::InvalidPackPrice)?;
    let class_id = required_string(object.get("class_id"), EngineError::InvalidPackPrice)?;
    let resale_minor = non_negative_money(object.get("resale_minor"))?;
    let parts_minor = non_negative_money(object.get("parts_minor"))?;
    let scrap_minor = non_negative_money(object.get("scrap_minor"))?;
    Ok(Price {
        class_id,
        resale_minor: MinorUnits(resale_minor),
        parts_minor: MinorUnits(parts_minor),
        scrap_minor: MinorUnits(scrap_minor),
    })
}

fn non_negative_money(value: Option<&Value>) -> Result<i64, EngineError> {
    value
        .and_then(Value::as_i64)
        .filter(|amount| *amount >= 0)
        .ok_or(EngineError::NegativePrice)
}

fn parse_partner(value: &Value) -> Result<Partner, EngineError> {
    let object = value.as_object().ok_or(EngineError::InvalidPackPartner)?;
    let id = required_string(object.get("id"), EngineError::InvalidPartnerId)?;
    let name = required_string(object.get("name"), EngineError::InvalidPartnerName)?;
    let kind_value = object
        .get("kind")
        .and_then(Value::as_str)
        .ok_or(EngineError::InvalidPartnerKind)?;
    let kind: PartnerKind = serde_json::from_value(Value::String(kind_value.to_owned()))
        .map_err(|_| EngineError::InvalidPartnerKind)?;
    let (lat, lng) = parse_partner_coordinates(object)?;
    let accepts = parse_partner_accepts(object.get("accepts"))?;
    Ok(Partner {
        id,
        name,
        kind,
        lat,
        lng,
        accepts,
    })
}

fn parse_partner_coordinates(
    object: &serde_json::Map<String, Value>,
) -> Result<(f64, f64), EngineError> {
    let lat = object
        .get("lat")
        .and_then(Value::as_f64)
        .ok_or(EngineError::InvalidPartnerCoordinates)?;
    let lng = object
        .get("lng")
        .and_then(Value::as_f64)
        .ok_or(EngineError::InvalidPartnerCoordinates)?;
    if !pack::valid_coordinates(lat, lng) {
        return Err(EngineError::InvalidPartnerCoordinates);
    }
    Ok((lat, lng))
}

fn parse_partner_accepts(value: Option<&Value>) -> Result<Vec<String>, EngineError> {
    let values = value
        .and_then(Value::as_array)
        .ok_or(EngineError::InvalidPartnerAccepts)?;
    let accepts = values
        .iter()
        .map(|item| required_string(Some(item), EngineError::InvalidPartnerAccepts))
        .collect::<Result<Vec<_>, _>>()?;
    let mut identifiers = std::collections::HashSet::new();
    if accepts
        .iter()
        .any(|class_id| !identifiers.insert(class_id.as_str()))
    {
        return Err(EngineError::DuplicatePartnerClass);
    }
    Ok(accepts)
}

fn parse_rules(value: Option<&Value>) -> Result<Rules, EngineError> {
    let object = value
        .and_then(Value::as_object)
        .ok_or(EngineError::InvalidPackRules)?;
    let min_confidence_bp = basis_points(object.get("min_confidence_bp"))?;
    let swell_threshold_bp = basis_points(object.get("swell_threshold_bp"))?;
    let repair_value_factor_bp = basis_points(object.get("repair_value_factor_bp"))?;
    let hazard_values = object
        .get("extra_hazard_classes")
        .and_then(Value::as_array)
        .ok_or(EngineError::InvalidHazardClasses)?;
    let extra_hazard_classes = hazard_values
        .iter()
        .map(|item| required_string(Some(item), EngineError::InvalidHazardClasses))
        .collect::<Result<Vec<_>, _>>()?;
    let mut identifiers = std::collections::HashSet::new();
    if extra_hazard_classes
        .iter()
        .any(|class_id| !identifiers.insert(class_id.as_str()))
    {
        return Err(EngineError::DuplicateHazardClass);
    }
    Ok(Rules {
        min_confidence_bp,
        swell_threshold_bp,
        repair_value_factor_bp,
        extra_hazard_classes,
    })
}

fn basis_points(value: Option<&Value>) -> Result<ConfidenceBp, EngineError> {
    value
        .and_then(Value::as_i64)
        .filter(|score| (0..=i64::from(BASIS_POINTS_U16)).contains(score))
        .map(|score| ConfidenceBp(score as u16))
        .ok_or(EngineError::BasisPointsOutOfRange)
}

/// Expose the stable engine version to native callers and the browser bridge.
///
/// # Inputs
/// Takes no arguments.
/// # Outputs
/// Returns the semantic version embedded in every passport.
/// # Errors
/// This constant lookup cannot fail.
/// # Invariants
/// Native and WebAssembly builds report the same version.
pub fn engine_version() -> &'static str {
    rules::ENGINE_VERSION
}
