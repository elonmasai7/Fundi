//! Exact Rust/Python contract checks against the shared JSON fixture set.

use proptest::prelude::*;
use serde_json::{json, Value};

use salvage_engine::{assess_json, types::{ConfidenceBp, RegionPack}};

const CASES: &str = include_str!("../../fixtures/cases.json");
const FIXTURE_PACKS: &str = include_str!("../../fixtures/packs.json");
const KE_PACK: &str = include_str!("../../regions/KE.json");
const DE_PACK: &str = include_str!("../../regions/DE.json");

fn pack_for(reference: &str) -> Value {
    match reference {
        "KE" => serde_json::from_str(KE_PACK).expect("valid KE test pack"),
        "DE" => serde_json::from_str(DE_PACK).expect("valid DE test pack"),
        _ => {
            let packs: Value =
                serde_json::from_str(FIXTURE_PACKS).expect("valid fixture pack catalog");
            packs.get(reference).expect("fixture pack reference exists").clone()
        }
    }
}

#[test]
fn matches_every_shared_fixture_exactly() {
    let document: Value = serde_json::from_str(CASES).expect("valid parity fixtures");
    let cases = document["cases"].as_array().expect("cases array");
    assert!(cases.len() >= 40);
    for case in cases {
        let input = json!({
            "request": case["request"].clone(),
            "pack": pack_for(case["pack_ref"].as_str().expect("pack reference")),
        });
        let actual: Value =
            serde_json::from_str(&assess_json(&input.to_string())).expect("engine JSON");
        assert_eq!(actual, case["expected_passport_or_error"], "case {}", case["name"]);
    }
}

fn ke_pack() -> RegionPack {
    serde_json::from_str(KE_PACK).expect("valid KE test pack")
}

fn tie_pack() -> RegionPack {
    let packs: Value = serde_json::from_str(FIXTURE_PACKS).expect("valid fixture pack catalog");
    serde_json::from_value(packs["TEST_TIE"].clone()).expect("valid tie test pack")
}

proptest! {
    #[test]
    fn hazard_rule_wins_for_every_confidence(confidence in 0_u16..=10_000) {
        let mut pack = ke_pack();
        pack.rules.extra_hazard_classes = vec!["smartphone".to_owned()];
        let request = salvage_engine::types::AssessRequest {
            class_id: "smartphone".to_owned(),
            confidence_bp: ConfidenceBp(confidence),
            swollen_battery_bp: None,
            condition: salvage_engine::types::Condition::PowersOn,
            location: None,
        };
        let passport = salvage_engine::rules::assess(&request, &pack)
            .expect("valid hazard passport");
        prop_assert_eq!(passport.disposition, salvage_engine::types::Disposition::Hazardous);
        prop_assert_eq!(passport.value_minor.0, 0);
    }

    #[test]
    fn swelling_hazard_precedes_confidence_and_price(
        confidence in 0_u16..=10_000,
        swelling in 0_u16..=10_000,
    ) {
        let pack = ke_pack();
        let request = salvage_engine::types::AssessRequest {
            class_id: "smartphone".to_owned(),
            confidence_bp: ConfidenceBp(confidence),
            swollen_battery_bp: Some(ConfidenceBp(swelling)),
            condition: salvage_engine::types::Condition::PowersOn,
            location: None,
        };
        let passport = salvage_engine::rules::assess(&request, &pack)
            .expect("valid swelling assessment");
        if swelling >= pack.rules.swell_threshold_bp.0 {
            prop_assert_eq!(passport.disposition, salvage_engine::types::Disposition::Hazardous);
            prop_assert_eq!(passport.value_minor.0, 0);
            prop_assert_eq!(passport.hazards.len(), 1);
        }
    }

    #[test]
    fn destination_count_and_order_invariants(
        confidence in 0_u16..=10_000,
        lat in -90.0_f64..=90.0_f64,
        lng in -180.0_f64..=180.0_f64,
    ) {
        let pack = tie_pack();
        let request = salvage_engine::types::AssessRequest {
            class_id: "smartphone".to_owned(),
            confidence_bp: ConfidenceBp(confidence),
            swollen_battery_bp: None,
            condition: salvage_engine::types::Condition::PowersOn,
            location: Some(salvage_engine::types::Coordinates { lat, lng }),
        };
        let passport = salvage_engine::rules::assess(&request, &pack).expect("valid passport");
        prop_assert!(passport.value_minor.0 >= 0);
        prop_assert!(passport.destinations.len() <= 3);
        let mut sorted = passport.destinations.clone();
        sorted.sort_by(|a, b| {
            (a.distance_m, a.partner_id.as_str())
                .cmp(&(b.distance_m, b.partner_id.as_str()))
        });
        prop_assert_eq!(passport.destinations, sorted);
    }
}
