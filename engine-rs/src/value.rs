//! Deterministic integer-only value calculations for passport amounts.

use crate::error::EngineError;
use crate::types::{ConfidenceBp, MinorUnits};

/// Basis-point scale represented as an unsigned domain value.
pub const BASIS_POINTS_U16: u16 = 10_000;
/// Basis-point scale used for widened integer money arithmetic.
pub const BASIS_POINTS: i128 = 10_000;

/// Apply confidence to a non-negative minor-unit base using round-half-up.
///
/// # Inputs
/// `base_minor` is a validated non-negative amount; `confidence_bp` is 0..=10000.
/// # Outputs
/// Returns the rounded amount in signed 64-bit minor currency units.
/// # Errors
/// Returns `ValueOverflow` if the result cannot fit in an `i64`.
/// # Invariants
/// Multiplication and rounding use `i128`, so the intermediate cannot overflow.
pub fn confidence_adjusted_value(
    base_minor: MinorUnits,
    confidence_bp: ConfidenceBp,
) -> Result<MinorUnits, EngineError> {
    let numerator = i128::from(base_minor.0) * i128::from(confidence_bp.0);
    let rounded = (numerator + BASIS_POINTS / 2) / BASIS_POINTS;
    i64::try_from(rounded)
        .map(MinorUnits)
        .map_err(|_| EngineError::ValueOverflow)
}

/// Compute the repair base using integer minor units and floor division.
///
/// # Inputs
/// `resale_minor` is non-negative and `repair_factor_bp` is 0..=10000.
/// # Outputs
/// Returns the intermediate value as integer minor currency units.
/// # Errors
/// Does not return an error for validated inputs because the result cannot exceed
/// the original non-negative `i64` amount.
/// # Invariants
/// Integer floor division avoids floating-point money calculations.
pub fn repair_base_minor(resale_minor: MinorUnits, repair_factor_bp: ConfidenceBp) -> MinorUnits {
    let numerator = i128::from(resale_minor.0) * i128::from(repair_factor_bp.0);
    MinorUnits((numerator / BASIS_POINTS) as i64)
}
