//! Haversine calculations used to rank partner destinations.

use crate::types::{Coordinates, Meters};

/// Mean Earth radius in meters from the engine contract.
pub const EARTH_RADIUS_METERS: f64 = 6_371_008.8;

/// Return the great-circle distance between two valid points, rounded to meters.
///
/// # Inputs
/// `start` and `end` contain validated latitude and longitude in degrees.
/// # Outputs
/// Returns a non-negative integer number of meters.
/// # Errors
/// This pure function has no error path for validated coordinates.
pub fn haversine_meters(start: Coordinates, end: Coordinates) -> Meters {
    let lat1 = start.lat.to_radians();
    let lat2 = end.lat.to_radians();
    let delta_lat = lat2 - lat1;
    let delta_lng = (end.lng - start.lng).to_radians();
    let sin_lat = (delta_lat / 2.0).sin();
    let sin_lng = (delta_lng / 2.0).sin();
    let hav = sin_lat * sin_lat + lat1.cos() * lat2.cos() * sin_lng * sin_lng;
    let bounded = hav.clamp(0.0, 1.0);
    let angle = 2.0 * bounded.sqrt().asin();
    Meters((EARTH_RADIUS_METERS * angle).round() as i64)
}
