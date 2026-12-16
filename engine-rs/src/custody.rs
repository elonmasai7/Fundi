//! Canonical format-v1 signed passports, strict verification, and level-2 checks.

use crate::types::{ConfidenceBp, Disposition, HazardCode, MinorUnits, ReasonCode};

/// Domain separator included in every signed format-v1 message.
pub const DOMAIN_TAG: &[u8; 17] = b"fundi.passport.v1";
/// Prefix shared by supported and future Fundi passport formats.
pub const DOMAIN_PREFIX: &[u8; 16] = b"fundi.passport.v";
/// Text prefix placed before the unpadded URL-safe Base64 envelope.
pub const TEXT_PREFIX: &str = "FUNDI1.";
/// Signature width in bytes required by Ed25519.
pub const SIGNATURE_BYTES: usize = 64;
/// Public-key width in bytes required by Ed25519.
pub const PUBLIC_KEY_BYTES: usize = 32;
/// SHA-256 digest width in bytes.
pub const DIGEST_BYTES: usize = 32;
/// Maximum complete message-plus-signature envelope size in bytes.
pub const MAX_ENVELOPE_BYTES: usize = 512;
/// Seed width in bytes required by Ed25519.
pub const SEED_BYTES: usize = 32;
/// Maximum number of bytes in an engine or region-pack version string.
pub const MAX_VERSION_STRING_BYTES: usize = 32;
/// Maximum number of bytes in a device class identifier.
pub const MAX_CLASS_ID_BYTES: usize = 64;
/// Width in bytes of a region identifier.
pub const REGION_CODE_BYTES: usize = 2;
/// Width in bytes of an ISO currency code.
pub const CURRENCY_CODE_BYTES: usize = 3;
/// Maximum number of sorted hazard codes in one record.
pub const MAX_HAZARDS: usize = 16;
/// Minimum canonical message size when the optional swelling score is absent.
pub const MIN_MESSAGE_BYTES: usize = 111;
/// Minimum complete envelope size, including its detached signature.
pub const MIN_ENVELOPE_BYTES: usize = MIN_MESSAGE_BYTES + SIGNATURE_BYTES;
/// Maximum text-form length before Base64URL decoding.
pub const MAX_TEXT_BYTES: usize = TEXT_PREFIX.len() + (MAX_ENVELOPE_BYTES * 4).div_ceil(3);

const BASIS_POINTS_MAX: u16 = 10_000;

mod codec;
mod record;
mod registry;
mod sign;
mod verify;

pub use codec::{decode_message, encode_message};
pub use record::{
    Assurance, CustodyError, Digest32, IssuedDay, NotRederivedReason, PassportRecord,
    PublicKey32, RecordInputs, VerifyOutcome,
};
pub use sign::{issue, public_key_from_seed};
pub use verify::{decode_text_form, verify, PackBytes, VerifyContext};

use record::validate_record;
use registry::{
    condition_code, decode_condition, decode_disposition, decode_hazard, decode_reason,
    disposition_code, hazard_code, reason_code,
};
