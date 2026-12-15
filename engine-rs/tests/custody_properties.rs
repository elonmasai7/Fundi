//! Property checks for signing, verification, and hazard-preserving records.

use proptest::prelude::*;
use sha2::{Digest, Sha256};

use salvage_engine::custody::{
    self, Assurance, Digest32, IssuedDay, PassportRecord, RecordInputs, VerifyContext,
};
use salvage_engine::rules::assess;
use salvage_engine::types::{
    AssessRequest, Condition, ConfidenceBp, Disposition, HazardCode, MinorUnits, ReasonCode,
    RegionPack,
};

const PACK_BYTES: &[u8] = include_bytes!("../../regions/KE.json");
const SEED: [u8; 32] = [7; 32];

fn make_inputs(confidence: u16, condition: Condition, swelling: Option<u16>) -> RecordInputs {
    let pack: RegionPack =
        serde_json::from_slice(PACK_BYTES).expect("valid committed region pack");
    let request = AssessRequest {
        class_id: "smartphone".to_owned(),
        confidence_bp: ConfidenceBp(confidence),
        swollen_battery_bp: swelling.map(ConfidenceBp),
        condition,
        location: None,
    };
    let passport = assess(&request, &pack).expect("generated request remains valid");
    let digest_bytes: [u8; 32] = Sha256::digest(PACK_BYTES).into();
    RecordInputs {
        engine_version: "1.0.0".to_owned(),
        region: pack.region,
        pack_version: pack.version.to_string(),
        pack_digest: Digest32::new(&digest_bytes).expect("SHA-256 has a fixed width"),
        issued_day: IssuedDay(20_000),
        class_id: request.class_id,
        condition,
        confidence_bp: ConfidenceBp(confidence),
        swollen_battery_bp: swelling.map(ConfidenceBp),
        disposition: passport.disposition,
        value_minor: passport.value_minor,
        currency: passport.currency,
        hazards: passport.hazards,
        reason: passport.reason,
    }
}

proptest! {
    #[test]
    fn every_valid_signed_record_verifies(
        confidence in 0_u16..=10_000,
        condition in prop_oneof![
            Just(Condition::PowersOn),
            Just(Condition::MinorFault),
            Just(Condition::Dead),
            Just(Condition::Damaged),
        ],
        issued_day in 0_u32..=u32::MAX,
    ) {
        let mut inputs = make_inputs(confidence, condition, None);
        inputs.issued_day = IssuedDay(issued_day);
        let text = custody::issue(inputs, &SEED).expect("valid record can be signed");
        let result = custody::verify(
            &text,
            VerifyContext {
                pack: None,
                engine_version: "1.0.0",
            },
        ).expect("issued record verifies");
        prop_assert_eq!(
            result.assurance,
            Assurance::IntegrityOnly(custody::NotRederivedReason::PackNotAvailable)
        );
        prop_assert_eq!(result.record.condition(), condition);
        prop_assert_eq!(result.record.confidence_bp(), ConfidenceBp(confidence));
        prop_assert!(result.record.value_minor().0 >= 0);
    }

    #[test]
    fn canonical_encoding_roundtrips_and_distinguishes_issue_days(
        confidence in 0_u16..=10_000,
        day_a in 0_u32..=u32::MAX,
        day_b in 0_u32..=u32::MAX,
    ) {
        prop_assume!(day_a != day_b);
        let mut inputs_a = make_inputs(confidence, Condition::Dead, None);
        inputs_a.issued_day = IssuedDay(day_a);
        let mut inputs_b = inputs_a.clone();
        inputs_b.issued_day = IssuedDay(day_b);
        let public_key = custody::public_key_from_seed(&SEED)
            .expect("the fixed test seed produces a valid public key");
        let record_a = PassportRecord::new(public_key, inputs_a)
            .expect("generated test inputs form a valid record");
        let record_b = PassportRecord::new(public_key, inputs_b)
            .expect("generated test inputs form a valid record");
        let encoded_a = custody::encode_message(&record_a)
            .expect("the first valid record can be encoded");
        let encoded_b = custody::encode_message(&record_b)
            .expect("the second valid record can be encoded");
        prop_assert_eq!(custody::decode_message(&encoded_a).expect("round trip"), record_a);
        prop_assert_ne!(encoded_a, encoded_b);
    }

    #[test]
    fn swollen_battery_hazard_survives_signing(
        confidence in 0_u16..=10_000,
        swelling in 7_000_u16..=10_000,
    ) {
        let inputs = make_inputs(confidence, Condition::PowersOn, Some(swelling));
        let text = custody::issue(inputs, &SEED).expect("valid hazard record can be signed");
        let result = custody::verify(
            &text,
            VerifyContext {
                pack: None,
                engine_version: "1.0.0",
            },
        ).expect("signed hazard record verifies");
        prop_assert_eq!(result.record.disposition(), Disposition::Hazardous);
        prop_assert_eq!(result.record.value_minor(), MinorUnits(0));
        prop_assert_eq!(
            result.record.hazards(),
            &[HazardCode::SwollenLithiumBattery]
        );
        prop_assert_eq!(result.record.reason(), ReasonCode::BatterySwelling);
    }
}
