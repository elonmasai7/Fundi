//! Assert Rust emits the exact Python-generated format-v1 custody vectors.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;
use ed25519_dalek::{Signer, SigningKey};
use serde_json::Value;

use salvage_engine::custody::{self, Assurance, Digest32, IssuedDay, RecordInputs, VerifyContext};
use salvage_engine::types::{
    Condition, ConfidenceBp, Disposition, HazardCode, MinorUnits, ReasonCode,
};

const FIXTURE: &str = include_str!("../../fixtures/custody.json");

fn vector_document() -> Value {
    serde_json::from_str(FIXTURE).expect("committed generated custody fixture must parse")
}

fn decode(value: &str) -> Vec<u8> {
    URL_SAFE_NO_PAD
        .decode(value)
        .expect("fixture values must use base64url")
}

fn typed_inputs(fields: &Value) -> RecordInputs {
    let hazards = fields["hazards"]
        .as_array()
        .expect("hazards array")
        .iter()
        .map(|value| serde_json::from_value::<HazardCode>(value.clone()).expect("known hazard"))
        .collect();
    let digest = decode(fields["pack_digest_b64url"].as_str().expect("digest"));
    RecordInputs {
        engine_version: fields["engine_version"]
            .as_str()
            .expect("engine version")
            .to_owned(),
        region: fields["region"].as_str().expect("region").to_owned(),
        pack_version: fields["pack_version"]
            .as_str()
            .expect("pack version")
            .to_owned(),
        pack_digest: Digest32::new(&digest).expect("digest width"),
        issued_day: IssuedDay(fields["issued_day"].as_u64().expect("issued day") as u32),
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
        currency: fields["currency"].as_str().expect("currency").to_owned(),
        hazards,
        reason: serde_json::from_value::<ReasonCode>(fields["reason"].clone())
            .expect("reason"),
    }
}

#[test]
fn rust_matches_generated_python_message_signature_and_text() {
    let document = vector_document();
    let vector = &document["vectors"][0];
    let seed_bytes = decode(vector["seed_b64url"].as_str().expect("seed"));
    let seed: [u8; 32] = seed_bytes
        .as_slice()
        .try_into()
        .expect("seed width");
    let inputs = typed_inputs(&vector["inputs"]);
    let text = custody::issue(inputs, &seed).expect("issue valid record");

    assert_eq!(text.as_str(), vector["text"].as_str().expect("text"));
    let (message, signature) = custody::decode_text_form(&text).expect("decode issued text");
    assert_eq!(
        message,
        decode(vector["message_b64url"].as_str().expect("message"))
    );
    assert_eq!(
        signature,
        decode(vector["signature_b64url"].as_str().expect("signature"))
    );
    let record = custody::decode_message(&message).expect("record");
    assert_eq!(custody::encode_message(&record).expect("encode"), message);
}

#[test]
fn rust_matches_rfc8032_section_7_1_vector_one() {
    let vector = &vector_document()["rfc8032_test_vector_1"];
    let seed_bytes = decode(vector["seed_b64url"].as_str().expect("seed"));
    let seed: [u8; 32] = seed_bytes
        .as_slice()
        .try_into()
        .expect("RFC seed width");
    let signing_key = SigningKey::from_bytes(&seed);
    let signature = signing_key.sign(b"");
    assert_eq!(
        URL_SAFE_NO_PAD.encode(signing_key.verifying_key().to_bytes()),
        vector["public_key_b64url"].as_str().expect("public key")
    );
    assert_eq!(
        URL_SAFE_NO_PAD.encode(signature.to_bytes()),
        vector["signature_b64url"].as_str().expect("signature")
    );
}

#[test]
fn supplied_region_pack_produces_level_two_assurance() {
    let vector = vector_document();
    let text = vector["vectors"][0]["text"].as_str().expect("text");
    let raw_pack = include_bytes!("../../regions/KE.json").to_vec();
    let pack = custody::PackBytes::from_bytes(raw_pack).expect("valid region pack");
    let result = custody::verify(
        text,
        VerifyContext {
            pack: Some(&pack),
            engine_version: "1.0.0",
        },
    )
    .expect("level two verification");
    assert_eq!(result.assurance, Assurance::IntegrityAndDecision);
}
