//! Deterministic Ed25519 issue operations and Base64URL envelope encoding.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;
use ed25519_dalek::{Signer, SigningKey};
use zeroize::Zeroize;

use super::{
    encode_message, CustodyError, PassportRecord, PublicKey32, RecordInputs, MAX_ENVELOPE_BYTES,
    SEED_BYTES, TEXT_PREFIX,
};

/// Derive the public key from a caller-provided Ed25519 seed.
///
/// # Inputs
/// `seed` must contain exactly 32 bytes from a cryptographically secure source.
/// # Outputs
/// Returns the 32-byte public key; the supplied seed is never persisted or logged.
/// # Errors
/// Returns `ValueOutOfRange` when the seed length is not exactly 32 bytes.
/// # Invariants
/// The local seed copy is zeroized and the signing key is dropped before return.
pub fn public_key_from_seed(seed: &[u8]) -> Result<PublicKey32, CustodyError> {
    let mut seed_copy: [u8; SEED_BYTES] = seed
        .try_into()
        .map_err(|_| CustodyError::ValueOutOfRange)?;
    let result = derive_public_key(&seed_copy);
    seed_copy.zeroize();
    result
}

fn derive_public_key(seed: &[u8; SEED_BYTES]) -> Result<PublicKey32, CustodyError> {
    let mut seed_array = *seed;
    let signing_key = SigningKey::from_bytes(&seed_array);
    seed_array.zeroize();
    let result = PublicKey32::new(signing_key.verifying_key().as_bytes());
    drop(signing_key);
    result
}

/// Sign a validated record deterministically with a caller-provided Ed25519 seed.
///
/// # Inputs
/// `inputs` contains the signed decision fields; `seed` must contain 32 bytes.
/// # Outputs
/// Returns the `FUNDI1.` text envelope containing the canonical message and signature.
/// # Errors
/// Returns a typed custody error for invalid fields, seed length, or envelope size.
/// # Invariants
/// Signing is deterministic; seed copies are zeroized and `SigningKey` is dropped before return.
pub fn issue(inputs: RecordInputs, seed: &[u8]) -> Result<String, CustodyError> {
    let mut seed_copy: [u8; SEED_BYTES] = seed
        .try_into()
        .map_err(|_| CustodyError::ValueOutOfRange)?;
    let result = issue_with_seed_copy(inputs, &seed_copy);
    seed_copy.zeroize();
    result
}

fn issue_with_seed_copy(
    inputs: RecordInputs,
    seed: &[u8; SEED_BYTES],
) -> Result<String, CustodyError> {
    let mut seed_array = *seed;
    let mut signing_key = SigningKey::from_bytes(&seed_array);
    seed_array.zeroize();
    let result = sign_record(inputs, &mut signing_key);
    drop(signing_key);
    result
}

fn sign_record(
    inputs: RecordInputs,
    signing_key: &mut SigningKey,
) -> Result<String, CustodyError> {
    let public_key = PublicKey32::new(signing_key.verifying_key().as_bytes())?;
    let record = PassportRecord::new(public_key, inputs)?;
    let message = encode_message(&record)?;
    let signature = signing_key.sign(&message);
    encode_envelope(&message, &signature.to_bytes())
}

fn encode_envelope(message: &[u8], signature: &[u8]) -> Result<String, CustodyError> {
    let envelope_len = message.len() + signature.len();
    if envelope_len > MAX_ENVELOPE_BYTES {
        return Err(CustodyError::FieldTooLong);
    }
    let mut envelope = Vec::with_capacity(envelope_len);
    envelope.extend_from_slice(message);
    envelope.extend_from_slice(signature);
    Ok(format!("{TEXT_PREFIX}{}", URL_SAFE_NO_PAD.encode(envelope)))
}
