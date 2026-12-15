//! Typed error codes returned by the decision engine.

use thiserror::Error;

/// Describe validation and calculation failures using stable machine codes.
#[derive(Debug, Error, Clone, PartialEq, Eq)]
pub enum EngineError {
    /// The outer JSON value or assessment request has an invalid shape.
    #[error("invalid_request")]
    InvalidRequest,
    /// The class identifier is missing or empty.
    #[error("invalid_class_id")]
    InvalidClassId,
    /// The confidence score is outside the inclusive basis-point range.
    #[error("confidence_out_of_range")]
    ConfidenceOutOfRange,
    /// The battery swelling score is outside the inclusive basis-point range.
    #[error("swollen_battery_out_of_range")]
    SwollenBatteryOutOfRange,
    /// The condition value is not one of the contract enum values.
    #[error("invalid_condition")]
    InvalidCondition,
    /// The user location is missing a coordinate or outside legal bounds.
    #[error("invalid_location")]
    InvalidLocation,
    /// The region-pack structure cannot be deserialized.
    #[error("invalid_pack")]
    InvalidPack,
    /// The region identifier is missing or malformed.
    #[error("invalid_pack_region")]
    InvalidPackRegion,
    /// The region-pack version must be positive.
    #[error("invalid_pack_version")]
    InvalidPackVersion,
    /// The currency must be a three-letter uppercase code.
    #[error("invalid_currency")]
    InvalidCurrency,
    /// The locale must use a conservative BCP 47-compatible shape.
    #[error("invalid_locale")]
    InvalidLocale,
    /// The data-status label is not supported.
    #[error("invalid_data_status")]
    InvalidDataStatus,
    /// Prices or partners must be arrays.
    #[error("invalid_pack_collections")]
    InvalidPackCollections,
    /// A price entry is missing required fields.
    #[error("invalid_pack_price")]
    InvalidPackPrice,
    /// A monetary amount is negative.
    #[error("negative_price")]
    NegativePrice,
    /// A price class identifier occurs more than once.
    #[error("duplicate_price_class")]
    DuplicatePriceClass,
    /// A partner list item is not an object with the required partner shape.
    #[error("invalid_pack_partner")]
    InvalidPackPartner,
    /// A partner identifier is missing or empty.
    #[error("invalid_partner_id")]
    InvalidPartnerId,
    /// A partner name is missing or empty.
    #[error("invalid_partner_name")]
    InvalidPartnerName,
    /// A partner kind is not a contract enum value.
    #[error("invalid_partner_kind")]
    InvalidPartnerKind,
    /// A partner coordinate is invalid.
    #[error("invalid_partner_coordinates")]
    InvalidPartnerCoordinates,
    /// Partner accepts must be a list of non-empty class identifiers.
    #[error("invalid_partner_accepts")]
    InvalidPartnerAccepts,
    /// A partner accepts the same class more than once.
    #[error("duplicate_partner_class")]
    DuplicatePartnerClass,
    /// A partner identifier occurs more than once.
    #[error("duplicate_partner_id")]
    DuplicatePartnerId,
    /// The rules object is missing or malformed.
    #[error("invalid_pack_rules")]
    InvalidPackRules,
    /// A rules basis-point value is above 10000.
    #[error("basis_points_out_of_range")]
    BasisPointsOutOfRange,
    /// The extra-hazard classes must be a list of non-empty strings.
    #[error("invalid_hazard_classes")]
    InvalidHazardClasses,
    /// An extra-hazard class occurs more than once.
    #[error("duplicate_hazard_class")]
    DuplicateHazardClass,
    /// The calculated money value cannot fit in signed 64-bit minor units.
    #[error("value_overflow")]
    ValueOverflow,
}

impl EngineError {
    /// Return the stable machine-readable code used by parity fixtures and APIs.
    ///
    /// # Inputs
    /// Borrows one typed engine error.
    /// # Outputs
    /// Returns its contract-defined static error code.
    /// # Errors
    /// This lookup cannot fail.
    /// # Invariants
    /// Codes remain stable across Rust, Python, and backend implementations.
    pub fn code(&self) -> &'static str {
        match self {
            Self::InvalidRequest => "invalid_request",
            Self::InvalidClassId => "invalid_class_id",
            Self::ConfidenceOutOfRange => "confidence_out_of_range",
            Self::SwollenBatteryOutOfRange => "swollen_battery_out_of_range",
            Self::InvalidCondition => "invalid_condition",
            Self::InvalidLocation => "invalid_location",
            Self::InvalidPack => "invalid_pack",
            Self::InvalidPackRegion => "invalid_pack_region",
            Self::InvalidPackVersion => "invalid_pack_version",
            Self::InvalidCurrency => "invalid_currency",
            Self::InvalidLocale => "invalid_locale",
            Self::InvalidDataStatus => "invalid_data_status",
            Self::InvalidPackCollections => "invalid_pack_collections",
            Self::InvalidPackPrice => "invalid_pack_price",
            Self::NegativePrice => "negative_price",
            Self::DuplicatePriceClass => "duplicate_price_class",
            Self::InvalidPackPartner => "invalid_pack_partner",
            Self::InvalidPartnerId => "invalid_partner_id",
            Self::InvalidPartnerName => "invalid_partner_name",
            Self::InvalidPartnerKind => "invalid_partner_kind",
            Self::InvalidPartnerCoordinates => "invalid_partner_coordinates",
            Self::InvalidPartnerAccepts => "invalid_partner_accepts",
            Self::DuplicatePartnerClass => "duplicate_partner_class",
            Self::DuplicatePartnerId => "duplicate_partner_id",
            Self::InvalidPackRules => "invalid_pack_rules",
            Self::BasisPointsOutOfRange => "basis_points_out_of_range",
            Self::InvalidHazardClasses => "invalid_hazard_classes",
            Self::DuplicateHazardClass => "duplicate_hazard_class",
            Self::ValueOverflow => "value_overflow",
        }
    }
}
