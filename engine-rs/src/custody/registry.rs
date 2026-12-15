//! Append-only numeric registries for all signed-passport domain enums.

use crate::types::{Condition, Disposition, HazardCode, ReasonCode};

use super::CustodyError;

const CONDITION_CODES: [u8; 4] = [1, 2, 3, 4];
const DISPOSITION_CODES: [u8; 5] = [1, 2, 3, 4, 5];
const HAZARD_CODES: [u8; 1] = [1];
const REASON_CODES: [u8; 7] = [1, 2, 3, 4, 5, 6, 7];

const CONDITION_POWERS_ON: u8 = CONDITION_CODES[0];
const CONDITION_MINOR_FAULT: u8 = CONDITION_CODES[1];
const CONDITION_DEAD: u8 = CONDITION_CODES[2];
const CONDITION_DAMAGED: u8 = CONDITION_CODES[3];
const DISPOSITION_REPAIR: u8 = DISPOSITION_CODES[0];
const DISPOSITION_HARVEST_PARTS: u8 = DISPOSITION_CODES[1];
const DISPOSITION_METAL_RECOVERY: u8 = DISPOSITION_CODES[2];
const DISPOSITION_HAZARDOUS: u8 = DISPOSITION_CODES[3];
const DISPOSITION_NEED_MORE_PHOTOS: u8 = DISPOSITION_CODES[4];
const HAZARD_SWOLLEN_LITHIUM_BATTERY: u8 = HAZARD_CODES[0];
const REASON_BATTERY_SWELLING: u8 = REASON_CODES[0];
const REASON_REGIONAL_HAZARD_CLASS: u8 = REASON_CODES[1];
const REASON_LOW_CONFIDENCE: u8 = REASON_CODES[2];
const REASON_UNKNOWN_CLASS: u8 = REASON_CODES[3];
const REASON_REPAIR_BEATS_PARTS: u8 = REASON_CODES[4];
const REASON_PARTS_BEAT_SCRAP: u8 = REASON_CODES[5];
const REASON_SAFE_METAL_RECOVERY: u8 = REASON_CODES[6];

const fn codes_are_unique_and_nonzero(codes: &[u8]) -> bool {
    let mut outer = 0;
    while outer < codes.len() {
        if codes[outer] == 0 {
            return false;
        }
        let mut inner = outer + 1;
        while inner < codes.len() {
            if codes[outer] == codes[inner] {
                return false;
            }
            inner += 1;
        }
        outer += 1;
    }
    true
}

const _: () = assert!(codes_are_unique_and_nonzero(&CONDITION_CODES));
const _: () = assert!(codes_are_unique_and_nonzero(&DISPOSITION_CODES));
const _: () = assert!(codes_are_unique_and_nonzero(&HAZARD_CODES));
const _: () = assert!(codes_are_unique_and_nonzero(&REASON_CODES));

pub(super) fn condition_code(value: Condition) -> u8 {
    match value {
        Condition::PowersOn => CONDITION_POWERS_ON,
        Condition::MinorFault => CONDITION_MINOR_FAULT,
        Condition::Dead => CONDITION_DEAD,
        Condition::Damaged => CONDITION_DAMAGED,
    }
}

pub(super) fn disposition_code(value: Disposition) -> u8 {
    match value {
        Disposition::Repair => DISPOSITION_REPAIR,
        Disposition::HarvestParts => DISPOSITION_HARVEST_PARTS,
        Disposition::MetalRecovery => DISPOSITION_METAL_RECOVERY,
        Disposition::Hazardous => DISPOSITION_HAZARDOUS,
        Disposition::NeedMorePhotos => DISPOSITION_NEED_MORE_PHOTOS,
    }
}

pub(super) fn hazard_code(value: HazardCode) -> u8 {
    match value {
        HazardCode::SwollenLithiumBattery => HAZARD_SWOLLEN_LITHIUM_BATTERY,
    }
}

pub(super) fn reason_code(value: ReasonCode) -> u8 {
    match value {
        ReasonCode::BatterySwelling => REASON_BATTERY_SWELLING,
        ReasonCode::RegionalHazardClass => REASON_REGIONAL_HAZARD_CLASS,
        ReasonCode::LowConfidence => REASON_LOW_CONFIDENCE,
        ReasonCode::UnknownClass => REASON_UNKNOWN_CLASS,
        ReasonCode::RepairBeatsParts => REASON_REPAIR_BEATS_PARTS,
        ReasonCode::PartsBeatScrap => REASON_PARTS_BEAT_SCRAP,
        ReasonCode::SafeMetalRecovery => REASON_SAFE_METAL_RECOVERY,
    }
}

pub(super) fn decode_condition(value: u8) -> Result<Condition, CustodyError> {
    match value {
        CONDITION_POWERS_ON => Ok(Condition::PowersOn),
        CONDITION_MINOR_FAULT => Ok(Condition::MinorFault),
        CONDITION_DEAD => Ok(Condition::Dead),
        CONDITION_DAMAGED => Ok(Condition::Damaged),
        _ => Err(CustodyError::UnknownEnumCode),
    }
}

pub(super) fn decode_disposition(value: u8) -> Result<Disposition, CustodyError> {
    match value {
        DISPOSITION_REPAIR => Ok(Disposition::Repair),
        DISPOSITION_HARVEST_PARTS => Ok(Disposition::HarvestParts),
        DISPOSITION_METAL_RECOVERY => Ok(Disposition::MetalRecovery),
        DISPOSITION_HAZARDOUS => Ok(Disposition::Hazardous),
        DISPOSITION_NEED_MORE_PHOTOS => Ok(Disposition::NeedMorePhotos),
        _ => Err(CustodyError::UnknownEnumCode),
    }
}

pub(super) fn decode_hazard(value: u8) -> Result<HazardCode, CustodyError> {
    match value {
        HAZARD_SWOLLEN_LITHIUM_BATTERY => Ok(HazardCode::SwollenLithiumBattery),
        _ => Err(CustodyError::UnknownEnumCode),
    }
}

pub(super) fn decode_reason(value: u8) -> Result<ReasonCode, CustodyError> {
    match value {
        REASON_BATTERY_SWELLING => Ok(ReasonCode::BatterySwelling),
        REASON_REGIONAL_HAZARD_CLASS => Ok(ReasonCode::RegionalHazardClass),
        REASON_LOW_CONFIDENCE => Ok(ReasonCode::LowConfidence),
        REASON_UNKNOWN_CLASS => Ok(ReasonCode::UnknownClass),
        REASON_REPAIR_BEATS_PARTS => Ok(ReasonCode::RepairBeatsParts),
        REASON_PARTS_BEAT_SCRAP => Ok(ReasonCode::PartsBeatScrap),
        REASON_SAFE_METAL_RECOVERY => Ok(ReasonCode::SafeMetalRecovery),
        _ => Err(CustodyError::UnknownEnumCode),
    }
}
