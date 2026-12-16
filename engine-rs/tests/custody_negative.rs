//! Table-driven format, canonicalization, and level-two failure tests.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;
use serde_json::Value;

use salvage_engine::custody::{
    self, Assurance, CustodyError, Digest32, IssuedDay, NotRederivedReason, PackBytes,
    RecordInputs, VerifyContext,
};
use salvage_engine::types::{
    Condition, ConfidenceBp, Disposition, HazardCode, MinorUnits, ReasonCode,
};

const FIXTURE: &str = include_str!("../../fixtures/custody.json");
const KE_PACK: &[u8] = include_bytes!("../../regions/KE.json");
const DE_PACK: &[u8] = include_bytes!("../../regions/DE.json");

struct FieldOffsets {
    region: usize,
    class_length: usize,
    condition: usize,
    confidence: usize,
    flag: usize,
    disposition: usize,
    value: usize,
    hazard_count: usize,
}

fn vector() -> Value {
    serde_json::from_str(FIXTURE).expect("generated custody fixture JSON")
}

fn decode(value: &str) -> Vec<u8> {
    URL_SAFE_NO_PAD
        .decode(value)
        .expect("generated base64url fixture")
}

fn field_offsets(message: &[u8]) -> FieldOffsets {
    let mut offset = 17 + 32;
    offset += 1 + usize::from(message[offset]);
    let region = offset;
    offset += 2;
    offset += 1 + usize::from(message[offset]);
    offset += 32 + 4;
    let class_length = offset;
    offset += 1 + usize::from(message[offset]);
    let condition = offset;
    offset += 1;
    let confidence = offset;
    offset += 2;
    let flag = offset;
    if message.get(flag) == Some(&1) {
        offset += 3;
    } else {
        offset += 1;
    }
    let disposition = offset;
    offset += 1;
    let value = offset;
    offset += 8 + 3;
    let hazard_count = offset;
    FieldOffsets {
        region,
        class_length,
        condition,
        confidence,
        flag,
        disposition,
        value,
        hazard_count,
    }
}

fn inputs(fields: &Value) -> RecordInputs {
    let digest = decode(
        fields["pack_digest_b64url"]
            .as_str()
            .expect("digest string"),
    );
    let hazards = fields["hazards"]
        .as_array()
        .expect("hazards array")
        .iter()
        .map(|item| serde_json::from_value::<HazardCode>(item.clone()).expect("hazard code"))
        .collect();
    RecordInputs {
        engine_version: fields["engine_version"]
            .as_str()
            .expect("engine version")
            .to_owned(),
        region: fields["region"]
            .as_str()
            .expect("region")
            .to_owned(),
        pack_version: fields["pack_version"]
            .as_str()
            .expect("pack version")
            .to_owned(),
        pack_digest: Digest32::new(&digest).expect("digest width"),
        issued_day: IssuedDay(fields["issued_day"].as_u64().expect("day") as u32),
        class_id: fields["class_id"].as_str().expect("class").to_owned(),
        condition: serde_json::from_value::<Condition>(fields["condition"].clone())
            .expect("condition"),
        confidence_bp: ConfidenceBp(fields["confidence_bp"].as_u64().expect("confidence") as u16),
        swollen_battery_bp: fields["swollen_battery_bp"]
            .as_u64()
            .map(|value| ConfidenceBp(value as u16)),
        disposition: serde_json::from_value::<Disposition>(fields["disposition"].clone())
            .expect("disposition"),
        value_minor: MinorUnits(fields["value_minor"].as_i64().expect("value")),
        currency: fields["currency"]
            .as_str()
            .expect("currency")
            .to_owned(),
        hazards,
        reason: serde_json::from_value::<ReasonCode>(fields["reason"].clone())
            .expect("reason"),
    }
}

#[test]
fn rejects_wrong_domain_unsupported_version_and_invalid_text_forms() {
    let message = decode(
        vector()["vectors"][0]["message_b64url"]
            .as_str()
            .expect("message"),
    );
    let mut wrong_domain = message.clone();
    wrong_domain[..17].copy_from_slice(b"not.fundi.domain!");
    assert_eq!(
        custody::decode_message(&wrong_domain),
        Err(CustodyError::MalformedEnvelope)
    );

    let mut future = message;
    future[..17].copy_from_slice(b"fundi.passport.v2");
    assert_eq!(
        custody::decode_message(&future),
        Err(CustodyError::UnsupportedVersion)
    );

    let vectors = vector();
    let valid_text = vectors["vectors"][0]["text"]
        .as_str()
        .expect("text");
    let context = VerifyContext {
        pack: None,
        engine_version: "1.0.0",
    };
    assert_eq!(
        custody::verify(&format!("{valid_text}="), VerifyContext { ..context }),
        Err(CustodyError::MalformedEnvelope)
    );
    assert_eq!(
        custody::verify("FUNDI1.bad value", VerifyContext { ..context }),
        Err(CustodyError::MalformedEnvelope)
    );
    assert_eq!(
        custody::verify(
            &format!("FUNDI1.{}", "A".repeat(700)),
            context,
        ),
        Err(CustodyError::MalformedEnvelope)
    );
}

#[test]
fn rejects_invalid_field_lengths_charset_enum_flags_scores_and_values() {
    let document = vector();
    let original = decode(
        document["vectors"][0]["message_b64url"]
            .as_str()
            .expect("message"),
    );
    let offsets = field_offsets(&original);

    let mut invalid_region = original.clone();
    invalid_region[offsets.region] = b'k';
    assert_eq!(
        custody::decode_message(&invalid_region).unwrap_err(),
        CustodyError::InvalidCharset
    );

    let mut too_long = original.clone();
    too_long[offsets.class_length] = 65;
    assert_eq!(
        custody::decode_message(&too_long).unwrap_err(),
        CustodyError::FieldTooLong
    );

    for index in [offsets.condition, offsets.disposition, original.len() - 1] {
        let mut changed = original.clone();
        changed[index] = 255;
        assert_eq!(
            custody::decode_message(&changed).unwrap_err(),
            CustodyError::UnknownEnumCode
        );
    }

    let mut bad_flag = original.clone();
    bad_flag[offsets.flag] = 2;
    assert_eq!(
        custody::decode_message(&bad_flag).unwrap_err(),
        CustodyError::InvalidFlag
    );

    let mut bad_score = original.clone();
    bad_score[offsets.confidence..offsets.confidence + 2]
        .copy_from_slice(&10_001_u16.to_be_bytes());
    assert_eq!(
        custody::decode_message(&bad_score).unwrap_err(),
        CustodyError::ValueOutOfRange
    );

    let mut negative = original.clone();
    negative[offsets.value..offsets.value + 8].copy_from_slice(&(-1_i64).to_be_bytes());
    assert_eq!(
        custody::decode_message(&negative).unwrap_err(),
        CustodyError::NegativeValue
    );

    let mut unknown_hazard = original.clone();
    unknown_hazard[offsets.hazard_count] = 1;
    unknown_hazard.insert(offsets.hazard_count + 1, 255);
    assert_eq!(
        custody::decode_message(&unknown_hazard).unwrap_err(),
        CustodyError::UnknownEnumCode
    );

    let mut zero_hazard = original.clone();
    zero_hazard[offsets.hazard_count] = 1;
    zero_hazard.insert(offsets.hazard_count + 1, 0);
    assert_eq!(
        custody::decode_message(&zero_hazard).unwrap_err(),
        CustodyError::UnknownEnumCode
    );

    let mut duplicate_hazard = original;
    duplicate_hazard[offsets.hazard_count] = 2;
    duplicate_hazard.insert(offsets.hazard_count + 1, 1);
    duplicate_hazard.insert(offsets.hazard_count + 2, 1);
    assert_eq!(
        custody::decode_message(&duplicate_hazard).unwrap_err(),
        CustodyError::HazardsNotCanonical
    );
}

#[test]
fn level_two_fails_closed_on_digest_or_recompute_mismatch_and_reports_integrity_only() {
    let document = vector();
    let text = document["vectors"][0]["text"].as_str().expect("text");
    let pack = PackBytes::from_bytes(KE_PACK.to_vec()).expect("KE pack");

    let mut altered_bytes = KE_PACK.to_vec();
    altered_bytes.push(b'\n');
    let changed_pack = PackBytes::from_bytes(altered_bytes)
        .expect("same JSON with different raw bytes");
    assert_eq!(
        custody::verify(
            text,
            VerifyContext {
                pack: Some(&changed_pack),
                engine_version: "1.0.0",
            },
        )
        .unwrap_err(),
        CustodyError::PackMismatch
    );

    let mut changed_inputs = inputs(&document["vectors"][0]["inputs"]);
    changed_inputs.value_minor.0 += 1;
    let changed_text = custody::issue(changed_inputs, &[3; 32])
        .expect("valid altered decision can be signed");
    assert_eq!(
        custody::verify(
            &changed_text,
            VerifyContext {
                pack: Some(&pack),
                engine_version: "1.0.0",
            },
        )
        .unwrap_err(),
        CustodyError::RecomputeMismatch
    );

    let old_engine = custody::verify(
        text,
        VerifyContext {
            pack: Some(&pack),
            engine_version: "9.9.9",
        },
    )
    .expect("signature valid");
    assert_eq!(
        old_engine.assurance,
        Assurance::IntegrityOnly(NotRederivedReason::EngineVersionDiffers)
    );

    let other_pack = PackBytes::from_bytes(DE_PACK.to_vec()).expect("DE pack");
    let other_region = custody::verify(
        text,
        VerifyContext {
            pack: Some(&other_pack),
            engine_version: "1.0.0",
        },
    )
    .expect("valid signature, different region");
    assert_eq!(
        other_region.assurance,
        Assurance::IntegrityOnly(NotRederivedReason::PackNotAvailable)
    );
}
