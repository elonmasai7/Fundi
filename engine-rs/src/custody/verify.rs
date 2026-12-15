//! Fail-closed envelope, signature, and optional decision verification.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;
use ed25519_dalek::{Signature, VerifyingKey};
use sha2::{Digest, Sha256};

use crate::rules::assess;
use crate::types::{AssessRequest, Passport, RegionPack};

use super::{
    decode_message, Assurance, CustodyError, NotRederivedReason, PassportRecord, VerifyOutcome,
    DIGEST_BYTES, DOMAIN_PREFIX, MAX_ENVELOPE_BYTES, MAX_TEXT_BYTES, MIN_ENVELOPE_BYTES,
    PUBLIC_KEY_BYTES, SIGNATURE_BYTES, TEXT_PREFIX,
};

/// Validated raw region-pack bytes and their parsed domain representation.
#[derive(Debug, Clone)]
pub struct PackBytes {
    raw_bytes: Vec<u8>,
    parsed_pack: RegionPack,
}

impl PackBytes {
    /// Parse and semantically validate the exact bytes supplied to the verifier.
    ///
    /// # Inputs
    /// `raw_bytes` is the complete region-pack JSON file, including its exact whitespace.
    /// # Outputs
    /// Returns the parsed pack paired with the untouched source bytes.
    /// # Errors
    /// Returns `PackMismatch` when JSON or semantic validation fails.
    /// # Invariants
    /// The byte vector is retained unchanged for the SHA-256 check.
    pub fn from_bytes(raw_bytes: Vec<u8>) -> Result<Self, CustodyError> {
        let parsed_pack: RegionPack = serde_json::from_slice(&raw_bytes)
            .map_err(|_| CustodyError::PackMismatch)?;
        crate::pack::validate_pack(&parsed_pack).map_err(|_| CustodyError::PackMismatch)?;
        Ok(Self {
            raw_bytes,
            parsed_pack,
        })
    }
}

/// Optional level-2 pack and current verifier engine version.
#[derive(Clone, Copy)]
pub struct VerifyContext<'a> {
    /// Exact bytes and parsed region pack, or none for integrity-only checking.
    pub pack: Option<&'a PackBytes>,
    /// Current verifier engine semantic version.
    pub engine_version: &'a str,
}

/// Decode a strict text form into the canonical message and detached signature.
///
/// # Inputs
/// `text` is an unmodified `FUNDI1.` Base64URL envelope string.
/// # Outputs
/// Returns the message bytes and final 64 signature bytes separately.
/// # Errors
/// Returns `MalformedEnvelope` for invalid prefix, alphabet, padding, or size.
/// # Invariants
/// Decoding is strict and re-encoding must reproduce the payload exactly.
pub fn decode_text_form(text: &str) -> Result<(Vec<u8>, Vec<u8>), CustodyError> {
    if text.len() > MAX_TEXT_BYTES || !text.starts_with(TEXT_PREFIX) {
        return Err(CustodyError::MalformedEnvelope);
    }
    let encoded = text
        .strip_prefix(TEXT_PREFIX)
        .ok_or(CustodyError::MalformedEnvelope)?;
    if encoded.is_empty() || !encoded.bytes().all(is_base64url_byte) {
        return Err(CustodyError::MalformedEnvelope);
    }
    let envelope = URL_SAFE_NO_PAD
        .decode(encoded)
        .map_err(|_| CustodyError::MalformedEnvelope)?;
    if URL_SAFE_NO_PAD.encode(&envelope) != encoded {
        return Err(CustodyError::MalformedEnvelope);
    }
    if !(MIN_ENVELOPE_BYTES..=MAX_ENVELOPE_BYTES).contains(&envelope.len()) {
        return Err(CustodyError::MalformedEnvelope);
    }
    let split = envelope.len() - SIGNATURE_BYTES;
    let message = envelope
        .get(..split)
        .ok_or(CustodyError::MalformedEnvelope)?
        .to_vec();
    let signature = envelope
        .get(split..)
        .ok_or(CustodyError::MalformedEnvelope)?
        .to_vec();
    Ok((message, signature))
}

fn is_base64url_byte(value: u8) -> bool {
    value.is_ascii_alphanumeric() || value == b'-' || value == b'_'
}

/// Verify signature integrity first, then optionally re-derive signed decisions.
///
/// # Inputs
/// `text` is the signed envelope; `context` optionally supplies exact pack bytes.
/// # Outputs
/// Returns `Verified` with the achieved assurance level.
/// # Errors
/// Returns a typed custody error for parsing, signature, digest, or recomputation failure.
/// # Invariants
/// Record fields affect the optional pack branch only after strict signature success.
pub fn verify(text: &str, context: VerifyContext<'_>) -> Result<VerifyOutcome, CustodyError> {
    let (message, signature_bytes) = decode_text_form(text)?;
    let record = decode_message(&message)?;
    let public_key_bytes: &[u8; PUBLIC_KEY_BYTES] = record
        .signer_public_key
        .as_bytes()
        .try_into()
        .map_err(|_| CustodyError::BadSignature)?;
    let public_key = VerifyingKey::from_bytes(public_key_bytes)
        .map_err(|_| CustodyError::BadSignature)?;
    let signature = Signature::from_slice(&signature_bytes)
        .map_err(|_| CustodyError::BadSignature)?;
    public_key
        .verify_strict(&message, &signature)
        .map_err(|_| CustodyError::BadSignature)?;
    let assurance = verify_pack(&record, context)?;
    Ok(VerifyOutcome { record, assurance })
}

fn verify_pack(
    record: &PassportRecord,
    context: VerifyContext<'_>,
) -> Result<Assurance, CustodyError> {
    let Some(pack_bytes) = context.pack else {
        return Ok(Assurance::IntegrityOnly(
            NotRederivedReason::PackNotAvailable,
        ));
    };
    let pack = &pack_bytes.parsed_pack;
    if pack.region != record.region || pack.version.to_string() != record.pack_version {
        return Ok(Assurance::IntegrityOnly(
            NotRederivedReason::PackNotAvailable,
        ));
    }
    let digest = Sha256::digest(&pack_bytes.raw_bytes);
    let digest_bytes: [u8; DIGEST_BYTES] = digest.into();
    if digest_bytes.as_slice() != record.pack_digest.as_bytes() {
        return Err(CustodyError::PackMismatch);
    }
    if record.engine_version != context.engine_version {
        return Ok(Assurance::IntegrityOnly(
            NotRederivedReason::EngineVersionDiffers,
        ));
    }
    recompute(record, pack)?;
    Ok(Assurance::IntegrityAndDecision)
}

fn recompute(record: &PassportRecord, pack: &RegionPack) -> Result<(), CustodyError> {
    let request = AssessRequest {
        class_id: record.class_id.clone(),
        confidence_bp: record.confidence_bp,
        swollen_battery_bp: record.swollen_battery_bp,
        condition: record.condition,
        location: None,
    };
    let passport = assess(&request, pack).map_err(|_| CustodyError::RecomputeMismatch)?;
    if !same_decision(record, &passport) {
        return Err(CustodyError::RecomputeMismatch);
    }
    Ok(())
}

fn same_decision(record: &PassportRecord, passport: &Passport) -> bool {
    record.disposition == passport.disposition
        && record.value_minor == passport.value_minor
        && record.currency == passport.currency
        && record.hazards == passport.hazards
        && record.reason == passport.reason
}
