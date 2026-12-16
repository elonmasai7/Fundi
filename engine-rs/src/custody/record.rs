//! Validated signed-passport domain records and format-v1 field invariants.

use serde::Serialize;
use thiserror::Error;

use crate::types::{
    Condition, ConfidenceBp, Disposition, HazardCode, MinorUnits, ReasonCode,
};

use super::registry::hazard_code;
use super::{
    BASIS_POINTS_MAX, CURRENCY_CODE_BYTES, DIGEST_BYTES, MAX_CLASS_ID_BYTES,
    MAX_HAZARDS, MAX_VERSION_STRING_BYTES, PUBLIC_KEY_BYTES, REGION_CODE_BYTES,
};

/// Identify a format-v1 validation or verification failure.
#[derive(Debug, Error, Clone, Copy, PartialEq, Eq)]
pub enum CustodyError {
    /// The prefix, length, or envelope framing is invalid.
    #[error("MalformedEnvelope")]
    MalformedEnvelope,
    /// The envelope contains an unsupported future domain tag.
    #[error("UnsupportedVersion")]
    UnsupportedVersion,
    /// A length-prefixed field exceeds its allowed width.
    #[error("FieldTooLong")]
    FieldTooLong,
    /// A field contains non-ASCII or disallowed characters.
    #[error("InvalidCharset")]
    InvalidCharset,
    /// An enum byte is zero or not present in the registry.
    #[error("UnknownEnumCode")]
    UnknownEnumCode,
    /// The optional-value flag is not zero or one.
    #[error("InvalidFlag")]
    InvalidFlag,
    /// A score, width, count, or unsigned field exceeds its range.
    #[error("ValueOutOfRange")]
    ValueOutOfRange,
    /// The signed monetary value is negative.
    #[error("NegativeValue")]
    NegativeValue,
    /// Hazard codes are duplicated or not strictly ascending.
    #[error("HazardsNotCanonical")]
    HazardsNotCanonical,
    /// The message contains bytes after the last specified field.
    #[error("TrailingBytes")]
    TrailingBytes,
    /// The decoded message differs from its canonical re-encoding.
    #[error("NonCanonical")]
    NonCanonical,
    /// The Ed25519 public-key/signature pair does not strictly verify.
    #[error("BadSignature")]
    BadSignature,
    /// Supplied exact region-pack bytes do not match the signed digest.
    #[error("PackMismatch")]
    PackMismatch,
    /// The region engine does not reproduce the signed decision fields.
    #[error("RecomputeMismatch")]
    RecomputeMismatch,
}

/// A fixed-size Ed25519 public key used in signed records.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(transparent)]
pub struct PublicKey32([u8; PUBLIC_KEY_BYTES]);

impl PublicKey32 {
    /// Validate and wrap exactly 32 raw public-key bytes.
    ///
    /// # Inputs
    /// `value` is the uncompressed Ed25519 public-key byte slice.
    /// # Outputs
    /// Returns a fixed-width `PublicKey32` wrapper.
    /// # Errors
    /// Returns `ValueOutOfRange` unless the slice contains exactly 32 bytes.
    /// # Invariants
    /// The wrapped bytes are never resized or normalized.
    pub fn new(value: &[u8]) -> Result<Self, CustodyError> {
        let bytes = value
            .try_into()
            .map_err(|_| CustodyError::ValueOutOfRange)?;
        Ok(Self(bytes))
    }

    /// Return the exact raw public-key bytes for encoding or verification.
    pub fn as_bytes(&self) -> &[u8] {
        &self.0
    }
}

/// A fixed-size SHA-256 digest of the exact region-pack file bytes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(transparent)]
pub struct Digest32([u8; DIGEST_BYTES]);

impl Digest32 {
    /// Validate and wrap exactly 32 digest bytes.
    ///
    /// # Inputs
    /// `value` is the SHA-256 output as a raw byte slice.
    /// # Outputs
    /// Returns a fixed-width `Digest32` wrapper.
    /// # Errors
    /// Returns `ValueOutOfRange` unless the slice contains exactly 32 bytes.
    /// # Invariants
    /// The wrapper retains the exact digest bytes without text conversion.
    pub fn new(value: &[u8]) -> Result<Self, CustodyError> {
        let bytes = value
            .try_into()
            .map_err(|_| CustodyError::ValueOutOfRange)?;
        Ok(Self(bytes))
    }

    /// Return the exact raw digest bytes for canonical encoding.
    pub fn as_bytes(&self) -> &[u8] {
        &self.0
    }
}

/// Whole UTC days since 1970-01-01, supplied by the caller.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(transparent)]
pub struct IssuedDay(pub u32);

/// Caller-supplied record fields; the signer public key is derived from the seed.
#[derive(Debug, Clone)]
pub struct RecordInputs {
    /// Semantic version of the engine that made the decision.
    pub engine_version: String,
    /// Two-letter uppercase region identifier.
    pub region: String,
    /// String representation of the region pack version.
    pub pack_version: String,
    /// SHA-256 of exact pack file bytes.
    pub pack_digest: Digest32,
    /// Whole UTC days since the Unix epoch.
    pub issued_day: IssuedDay,
    /// Normalized device class identifier.
    pub class_id: String,
    /// Observed operating condition.
    pub condition: Condition,
    /// Detector confidence in basis points.
    pub confidence_bp: ConfidenceBp,
    /// Optional battery-swelling confidence in basis points.
    pub swollen_battery_bp: Option<ConfidenceBp>,
    /// Engine disposition result.
    pub disposition: Disposition,
    /// Non-negative value in integer minor currency units.
    pub value_minor: MinorUnits,
    /// Three-letter uppercase ISO currency code.
    pub currency: String,
    /// Strictly ascending, duplicate-free hazard codes.
    pub hazards: Vec<HazardCode>,
    /// Machine-readable engine reason.
    pub reason: ReasonCode,
}

/// A validated record whose fields are the only bytes covered by the signature.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PassportRecord {
    pub(super) signer_public_key: PublicKey32,
    pub(super) engine_version: String,
    pub(super) region: String,
    pub(super) pack_version: String,
    pub(super) pack_digest: Digest32,
    pub(super) issued_day: IssuedDay,
    pub(super) class_id: String,
    pub(super) condition: Condition,
    pub(super) confidence_bp: ConfidenceBp,
    pub(super) swollen_battery_bp: Option<ConfidenceBp>,
    pub(super) disposition: Disposition,
    pub(super) value_minor: MinorUnits,
    pub(super) currency: String,
    pub(super) hazards: Vec<HazardCode>,
    pub(super) reason: ReasonCode,
}

impl PassportRecord {
    /// Validate and build the only record type accepted by the codec.
    ///
    /// # Inputs
    /// Accepts the derived public key and every caller-supplied signed field.
    /// # Outputs
    /// Returns an immutable record with private fields and canonical invariants.
    /// # Errors
    /// Returns a typed custody error for invalid strings, scores, money, or hazards.
    /// # Invariants
    /// No encoder or signer accepts a record that bypasses this constructor.
    pub fn new(public_key: PublicKey32, inputs: RecordInputs) -> Result<Self, CustodyError> {
        let record = Self {
            signer_public_key: public_key,
            engine_version: inputs.engine_version,
            region: inputs.region,
            pack_version: inputs.pack_version,
            pack_digest: inputs.pack_digest,
            issued_day: inputs.issued_day,
            class_id: inputs.class_id,
            condition: inputs.condition,
            confidence_bp: inputs.confidence_bp,
            swollen_battery_bp: inputs.swollen_battery_bp,
            disposition: inputs.disposition,
            value_minor: inputs.value_minor,
            currency: inputs.currency,
            hazards: inputs.hazards,
            reason: inputs.reason,
        };
        validate_record(&record)?;
        Ok(record)
    }

    /// Return the signer key embedded in this record.
    pub fn signer_public_key(&self) -> PublicKey32 {
        self.signer_public_key
    }

    /// Return the signed engine version.
    pub fn engine_version(&self) -> &str {
        &self.engine_version
    }

    /// Return the signed region identifier.
    pub fn region(&self) -> &str {
        &self.region
    }

    /// Return the signed pack version.
    pub fn pack_version(&self) -> &str {
        &self.pack_version
    }

    /// Return the exact-pack digest.
    pub fn pack_digest(&self) -> Digest32 {
        self.pack_digest
    }

    /// Return the caller-supplied issue day.
    pub fn issued_day(&self) -> IssuedDay {
        self.issued_day
    }

    /// Return the signed device class.
    pub fn class_id(&self) -> &str {
        &self.class_id
    }

    /// Return the signed operating condition.
    pub fn condition(&self) -> Condition {
        self.condition
    }

    /// Return the signed confidence score.
    pub fn confidence_bp(&self) -> ConfidenceBp {
        self.confidence_bp
    }

    /// Return the optional signed battery-swelling score.
    pub fn swollen_battery_bp(&self) -> Option<ConfidenceBp> {
        self.swollen_battery_bp
    }

    /// Return the signed disposition.
    pub fn disposition(&self) -> Disposition {
        self.disposition
    }

    /// Return the signed value.
    pub fn value_minor(&self) -> MinorUnits {
        self.value_minor
    }

    /// Return the signed currency.
    pub fn currency(&self) -> &str {
        &self.currency
    }

    /// Return the signed hazard list.
    pub fn hazards(&self) -> &[HazardCode] {
        &self.hazards
    }

    /// Return the signed decision reason.
    pub fn reason(&self) -> ReasonCode {
        self.reason
    }
}

/// Explain why a valid record was not re-derived against a region pack.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum NotRederivedReason {
    /// The matching region/version pack was not provided or available.
    PackNotAvailable,
    /// The verifier engine version differs from the signed engine version.
    EngineVersionDiffers,
}

/// State the assurance level for a successfully verified record.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", content = "reason")]
pub enum Assurance {
    /// Signature integrity was verified but decision recomputation was skipped.
    IntegrityOnly(NotRederivedReason),
    /// Signature integrity and decision recomputation both passed.
    IntegrityAndDecision,
}

/// A verified record and the exact assurance achieved by this verifier.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct VerifyOutcome {
    /// The validated record covered by the signature.
    pub record: PassportRecord,
    /// Signature-only or signature-plus-decision assurance.
    pub assurance: Assurance,
}

pub(super) fn validate_record(record: &PassportRecord) -> Result<(), CustodyError> {
    validate_version(&record.engine_version)?;
    validate_region(&record.region)?;
    validate_version(&record.pack_version)?;
    validate_class(&record.class_id)?;
    validate_currency(&record.currency)?;
    validate_score(record.confidence_bp)?;
    if let Some(score) = record.swollen_battery_bp {
        validate_score(score)?;
    }
    if record.value_minor.0 < 0 {
        return Err(CustodyError::NegativeValue);
    }
    if record.hazards.len() > MAX_HAZARDS {
        return Err(CustodyError::ValueOutOfRange);
    }
    let mut previous = 0;
    for hazard in &record.hazards {
        let code = hazard_code(*hazard);
        if code <= previous {
            return Err(CustodyError::HazardsNotCanonical);
        }
        previous = code;
    }
    Ok(())
}

fn validate_score(value: ConfidenceBp) -> Result<(), CustodyError> {
    if value.0 > BASIS_POINTS_MAX {
        return Err(CustodyError::ValueOutOfRange);
    }
    Ok(())
}

fn validate_version(value: &str) -> Result<(), CustodyError> {
    if value.len() > MAX_VERSION_STRING_BYTES {
        return Err(CustodyError::FieldTooLong);
    }
    if value.is_empty() || !value.bytes().all(is_version_byte) {
        return Err(CustodyError::InvalidCharset);
    }
    Ok(())
}

fn is_version_byte(value: u8) -> bool {
    value.is_ascii_alphanumeric() || matches!(value, b'.' | b'_' | b'+' | b'-')
}

fn validate_region(value: &str) -> Result<(), CustodyError> {
    if value.len() != REGION_CODE_BYTES || !value.bytes().all(|byte| byte.is_ascii_uppercase()) {
        return Err(CustodyError::InvalidCharset);
    }
    Ok(())
}

fn validate_class(value: &str) -> Result<(), CustodyError> {
    if value.len() > MAX_CLASS_ID_BYTES {
        return Err(CustodyError::FieldTooLong);
    }
    if value.is_empty()
        || !value.bytes().all(|byte| {
            byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_'
        })
    {
        return Err(CustodyError::InvalidCharset);
    }
    Ok(())
}

fn validate_currency(value: &str) -> Result<(), CustodyError> {
    if value.len() != CURRENCY_CODE_BYTES || !value.bytes().all(|byte| byte.is_ascii_uppercase()) {
        return Err(CustodyError::InvalidCharset);
    }
    Ok(())
}

