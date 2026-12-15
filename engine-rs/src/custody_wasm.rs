//! Thin WebAssembly conversions for signed-passport issue and verification.

use js_sys::JSON;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use wasm_bindgen::prelude::*;
use zeroize::Zeroize;

use crate::custody::{
    self, CustodyError, Digest32, IssuedDay, PackBytes, RecordInputs, VerifyContext,
    DIGEST_BYTES, SEED_BYTES,
};
use crate::types::AssessRequest;

/// Derive the installation public key from its caller-generated 32-byte seed.
#[wasm_bindgen]
pub fn public_key_from_seed(seed: &[u8]) -> Result<Vec<u8>, JsValue> {
    let mut seed_copy: [u8; SEED_BYTES] = seed
        .try_into()
        .map_err(|_| tagged_error(CustodyError::ValueOutOfRange))?;
    let result = custody::public_key_from_seed(&seed_copy)
        .map(|key| key.as_bytes().to_vec())
        .map_err(tagged_error);
    seed_copy.zeroize();
    result
}

/// Assess the request with supplied pack bytes and issue a signed QR value.
#[wasm_bindgen]
pub fn issue_passport(
    request_json: JsValue,
    pack_bytes: &[u8],
    seed: &[u8],
    issued_day: u32,
) -> Result<String, JsValue> {
    let mut seed_copy: [u8; SEED_BYTES] = seed
        .try_into()
        .map_err(|_| tagged_error(CustodyError::ValueOutOfRange))?;
    let result = issue_from_inputs(request_json, pack_bytes, &seed_copy, issued_day);
    seed_copy.zeroize();
    result.map_err(tagged_error)
}

fn issue_from_inputs(
    request_json: JsValue,
    pack_bytes: &[u8],
    seed: &[u8; SEED_BYTES],
    issued_day: u32,
) -> Result<String, CustodyError> {
    let request_value = stringify_request(request_json)?;
    let request = crate::parse_request(&request_value)
        .map_err(|_| CustodyError::ValueOutOfRange)?;
    let pack_value: Value = serde_json::from_slice(pack_bytes)
        .map_err(|_| CustodyError::PackMismatch)?;
    let pack = crate::parse_pack(&pack_value).map_err(|_| CustodyError::PackMismatch)?;
    let inputs = record_inputs(request, &pack, pack_bytes, issued_day)?;
    custody::issue(inputs, seed)
}

fn stringify_request(request_json: JsValue) -> Result<Value, CustodyError> {
    let serialized = JSON::stringify(&request_json)
        .map_err(|_| CustodyError::MalformedEnvelope)?;
    let text = serialized
        .as_string()
        .ok_or(CustodyError::MalformedEnvelope)?;
    serde_json::from_str(&text).map_err(|_| CustodyError::MalformedEnvelope)
}

fn record_inputs(
    mut request: AssessRequest,
    pack: &crate::types::RegionPack,
    pack_bytes: &[u8],
    issued_day: u32,
) -> Result<RecordInputs, CustodyError> {
    request.location = None;
    let passport = crate::rules::assess(&request, pack)
        .map_err(|_| CustodyError::RecomputeMismatch)?;
    let digest_bytes: [u8; DIGEST_BYTES] = Sha256::digest(pack_bytes).into();
    let digest = Digest32::new(&digest_bytes)?;
    Ok(RecordInputs {
        engine_version: crate::engine_version().to_owned(),
        region: pack.region.clone(),
        pack_version: pack.version.to_string(),
        pack_digest: digest,
        issued_day: IssuedDay(issued_day),
        class_id: request.class_id,
        condition: request.condition,
        confidence_bp: request.confidence_bp,
        swollen_battery_bp: request.swollen_battery_bp,
        disposition: passport.disposition,
        value_minor: passport.value_minor,
        currency: passport.currency,
        hazards: passport.hazards,
        reason: passport.reason,
    })
}

/// Verify a signed text value; optional bytes enable offline level-2 recomputation.
#[wasm_bindgen]
pub fn verify_passport(
    text: &str,
    pack_bytes: Option<Vec<u8>>,
    engine_version: &str,
) -> Result<JsValue, JsValue> {
    let integrity = custody::verify(
        text,
        VerifyContext {
            pack: None,
            engine_version,
        },
    )
    .map_err(tagged_error)?;
    let outcome = match pack_bytes {
        Some(raw_bytes) => {
            let pack = PackBytes::from_bytes(raw_bytes).map_err(tagged_error)?;
            custody::verify(
                text,
                VerifyContext {
                    pack: Some(&pack),
                    engine_version,
                },
            )
            .map_err(tagged_error)?
        }
        None => integrity,
    };
    serde_wasm_bindgen::to_value(&json!({
        "status": "Verified",
        "record": outcome.record,
        "assurance": outcome.assurance,
    }))
    .map_err(|_| tagged_error(CustodyError::MalformedEnvelope))
}

fn tagged_error(error: CustodyError) -> JsValue {
    let encoded = json!({ "code": error.to_string() }).to_string();
    match JSON::parse(&encoded) {
        Ok(value) => value,
        Err(_) => JsValue::NULL,
    }
}
