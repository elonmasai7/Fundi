//! Exhaustively assert that bit flips, truncations, and extensions never verify.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;
use serde_json::Value;

use salvage_engine::custody::{self, VerifyContext};

const FIXTURE: &str = include_str!("../../fixtures/custody.json");

fn vector_text() -> String {
    let document: Value = serde_json::from_str(FIXTURE).expect("fixture JSON");
    document["vectors"][0]["text"]
        .as_str()
        .expect("vector text")
        .to_owned()
}

fn assert_unverified(envelope: &[u8]) {
    let text = format!("FUNDI1.{}", URL_SAFE_NO_PAD.encode(envelope));
    assert!(
        custody::verify(
            &text,
            VerifyContext {
                pack: None,
                engine_version: "1.0.0",
            },
        )
        .is_err()
    );
}

#[test]
fn every_single_bit_flip_is_rejected() {
    let text = vector_text();
    custody::decode_text_form(&text).expect("valid generated fixture");
    let encoded = text.strip_prefix("FUNDI1.").expect("prefix");
    let envelope = URL_SAFE_NO_PAD.decode(encoded).expect("base64url");
    for index in 0..envelope.len() {
        for bit in 0..8 {
            let mut changed = envelope.clone();
            if let Some(byte) = changed.get_mut(index) {
                *byte ^= 1_u8 << bit;
            }
            assert_unverified(&changed);
        }
    }
}

#[test]
fn every_truncation_and_one_byte_extension_is_rejected() {
    let text = vector_text();
    let encoded = text.strip_prefix("FUNDI1.").expect("prefix");
    let envelope = URL_SAFE_NO_PAD.decode(encoded).expect("base64url");
    for length in 0..envelope.len() {
        assert_unverified(&envelope[..length]);
    }
    let mut extended = envelope;
    extended.push(0);
    assert_unverified(&extended);
}
