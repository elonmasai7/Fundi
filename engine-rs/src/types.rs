//! Domain enums and serializable data types used by the Fundi engine.

use serde::{Deserialize, Serialize};

/// Detector confidence or region threshold stored as integer basis points.
///
/// The tuple field is the whole-number score in the inclusive 0..=10000 range.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(transparent)]
pub struct ConfidenceBp(pub u16);

/// Monetary amount stored in integer minor currency units.
///
/// The tuple field is the signed 64-bit amount in the region pack's currency.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(transparent)]
pub struct MinorUnits(pub i64);

/// Great-circle distance stored as an integer number of meters.
///
/// The tuple field is the non-negative, rounded distance in meters.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(transparent)]
pub struct Meters(pub i64);

/// Operating condition observed for the device before disposition.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum Condition {
    /// Device powers on and functions normally.
    PowersOn,
    /// Device powers on but has a minor fault.
    MinorFault,
    /// Device is not operational.
    Dead,
    /// Device is physically damaged and requires safe recovery.
    Damaged,
}

/// Category of service provided by a regional partner.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum PartnerKind {
    /// Repairs devices for reuse.
    Repair,
    /// Refurbishes devices or harvests reusable parts.
    Refurbish,
    /// Accepts material for recycling.
    Recycler,
    /// Handles hazardous electronic waste.
    Hazardous,
}

/// Recommended disposition produced by the first-match rules.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum Disposition {
    /// Device is suitable for repair or refurbishment.
    Repair,
    /// Device should be sent for reusable component recovery.
    HarvestParts,
    /// Device should enter a material-recovery route.
    MetalRecovery,
    /// Device requires a hazardous-waste route.
    Hazardous,
    /// The detector confidence is too low for a disposition.
    NeedMorePhotos,
}

/// Machine-readable hazard identifier localized by the frontend.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum HazardCode {
    /// Battery swelling requires a hazardous handling route.
    SwollenLithiumBattery,
}

/// Machine-readable reason for the selected disposition.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum ReasonCode {
    /// Battery swelling overrode all other assessment rules.
    BatterySwelling,
    /// The device class is configured as hazardous in the active region.
    RegionalHazardClass,
    /// Detector confidence did not reach the regional minimum.
    LowConfidence,
    /// The device class has no price entry in this region pack.
    UnknownClass,
    /// Repair value is preferred to parts or scrap value.
    RepairBeatsParts,
    /// Reusable parts value is preferred to scrap value.
    PartsBeatScrap,
    /// Material recovery is the safe option for the damaged device.
    SafeMetalRecovery,
}

/// Validated geographic coordinates in decimal degrees.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct Coordinates {
    /// Latitude in the inclusive range -90 to 90 degrees.
    pub lat: f64,
    /// Longitude in the inclusive range -180 to 180 degrees.
    pub lng: f64,
}

/// Device assessment supplied by the browser or caller.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AssessRequest {
    /// Detector class identifier; unknown non-empty classes are valid inputs.
    pub class_id: String,
    /// Detector confidence as integer basis points from 0 through 10000.
    pub confidence_bp: ConfidenceBp,
    /// Optional battery-swelling confidence as integer basis points.
    pub swollen_battery_bp: Option<ConfidenceBp>,
    /// User-observed operating condition.
    pub condition: Condition,
    /// Optional user location used only for destination sorting.
    pub location: Option<Coordinates>,
}

/// Local value record for one device class.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Price {
    /// Detector class identifier.
    pub class_id: String,
    /// Resale value in integer minor currency units.
    pub resale_minor: MinorUnits,
    /// Parts value in integer minor currency units.
    pub parts_minor: MinorUnits,
    /// Scrap value in integer minor currency units.
    pub scrap_minor: MinorUnits,
}

/// Regional destination that accepts selected device classes.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Partner {
    /// Stable region-pack destination identifier.
    pub id: String,
    /// Human-readable destination name.
    pub name: String,
    /// Type of service offered by this partner.
    pub kind: PartnerKind,
    /// Destination latitude in decimal degrees.
    pub lat: f64,
    /// Destination longitude in decimal degrees.
    pub lng: f64,
    /// Device class identifiers accepted by this partner.
    pub accepts: Vec<String>,
}

/// Region-defined thresholds and hazard classifications.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Rules {
    /// Minimum detector confidence in basis points.
    pub min_confidence_bp: ConfidenceBp,
    /// Battery-swelling hazard threshold in basis points.
    pub swell_threshold_bp: ConfidenceBp,
    /// Repair valuation factor in basis points.
    pub repair_value_factor_bp: ConfidenceBp,
    /// Region-specific device classes requiring hazardous handling.
    pub extra_hazard_classes: Vec<String>,
}

/// Versioned regional pricing, destinations, and safety rules.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct RegionPack {
    /// Uppercase region identifier.
    pub region: String,
    /// Positive monotonically updated pack version.
    pub version: u64,
    /// ISO 4217 currency code.
    pub currency: String,
    /// BCP 47 locale used for display formatting.
    pub locale: String,
    /// Whether prices and partners are illustrative or verified.
    pub data_status: String,
    /// Device prices in integer minor units.
    pub prices: Vec<Price>,
    /// Regional destination partners.
    pub partners: Vec<Partner>,
    /// All region-specific decision thresholds.
    pub rules: Rules,
}

/// One selected destination and its rounded distance in meters.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Destination {
    /// Region-pack identifier for the destination partner.
    pub partner_id: String,
    /// Rounded great-circle distance in integer meters; zero means no origin supplied.
    pub distance_m: Meters,
}

/// Final machine-readable disposition output.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Passport {
    /// Selected end-of-life disposition.
    pub disposition: Disposition,
    /// Estimated value in integer minor currency units.
    pub value_minor: MinorUnits,
    /// ISO 4217 currency code from the active region pack.
    pub currency: String,
    /// Hazard identifiers requiring UI localization.
    pub hazards: Vec<HazardCode>,
    /// Reason identifier requiring UI localization.
    pub reason: ReasonCode,
    /// Up to three compatible destinations.
    pub destinations: Vec<Destination>,
    /// Semantic version of the engine producing the passport.
    pub engine_version: String,
}
