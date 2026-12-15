# ENGINE SPEC

Money is integer minor units (i64). Confidence and scores are integer basis
points (u16, 0..=10000), converted from model floats ONCE at the boundary by
round-half-away-from-zero of (x * 10000), clamped to 0..=10000. NaN or
out-of-range input is an error, not a clamp.

Input `AssessRequest`:
  class_id: String            (must be a known device class; unknown is allowed
                               and handled by rule 5)
  confidence_bp: u16
  swollen_battery_bp: Option<u16>
  condition: enum { PowersOn, MinorFault, Dead, Damaged }
  location: Option<{lat: f64, lng: f64}>   (validated: lat -90..90, lng -180..180)

Input `RegionPack` (schema in schemas/region_pack.schema.json):
  region, version, currency (ISO 4217), locale (BCP 47),
  prices[]: {class_id, resale_minor, parts_minor, scrap_minor}
  partners[]: {id, name, kind: enum{Repair,Refurbish,Recycler,Hazardous},
               lat, lng, accepts: [class_id]}
  rules: {min_confidence_bp, swell_threshold_bp, repair_value_factor_bp,
          extra_hazard_classes: [class_id]}

Output `Passport`:
  disposition: enum { Repair, HarvestParts, MetalRecovery, Hazardous,
                      NeedMorePhotos }
  value_minor: i64
  currency: String
  hazards: Vec<HazardCode>        (codes, NOT prose; the UI localizes them)
  reason: ReasonCode              (enum, NOT prose)
  destinations: Vec<Destination>  (max 3: {partner_id, distance_m})
  engine_version: String

Rule order (first match wins, evaluated top to bottom):
  1. Validate request and pack; return a typed error on invalid input.
  2. HAZARD: swollen_battery_bp >= rules.swell_threshold_bp
       -> Hazardous, value 0, hazards=[SwollenLithiumBattery],
          reason=BatterySwelling. Safety overrides price and confidence.
  3. HAZARD: class_id in rules.extra_hazard_classes
       -> Hazardous, value 0, reason=RegionalHazardClass.
  4. CONFIDENCE: confidence_bp < rules.min_confidence_bp
       -> NeedMorePhotos, value 0, reason=LowConfidence.
  5. UNKNOWN CLASS: no price entry
       -> MetalRecovery, value 0, reason=UnknownClass.
  6. CONDITION:
       PowersOn | MinorFault -> Repair; base = resale_minor *
         repair_value_factor_bp / 10000; reason=RepairBeatsParts
       Dead    -> HarvestParts; base = parts_minor; reason=PartsBeatScrap
       Damaged -> MetalRecovery; base = scrap_minor; reason=SafeMetalRecovery
  7. value_minor = round_half_up(base * confidence_bp / 10000), using i128
     intermediates to prevent overflow.
  8. DESTINATIONS: partners whose `accepts` contains class_id AND whose kind
     matches the disposition (Repair->Repair|Refurbish, HarvestParts->
     Refurbish|Repair, MetalRecovery->Recycler, Hazardous->Hazardous).
     Compute haversine distance in meters (f64, Earth radius 6_371_008.8 m),
     round to integer meters, sort by (distance_m, partner_id) ascending,
     take 3. If location is None, return the first 3 by partner_id.

## 9. CUSTODY: Signed Passports (format v1)

### 9.1 Purpose, claims, and non-goals

A *signed passport* is a compact, self-contained record that lets a third party
verify, offline and without an account, that a Disposition Passport was not
altered after it was issued.

What a valid signed passport PROVES:
- The record bytes are exactly what the holder of the embedded public key signed.
- (Level 2 only) Given the identified region pack, the decision fields are the
  ones the engine derives from the signed inputs.

What it does NOT prove (these MUST be stated in the README and in the verifier UI):
- That the physical device matches the photo or the class claimed.
- Who the signer is. The public key is a pseudonymous per-installation
  identifier, not an identity.
- That the issue date is true. It is self-asserted by the signer's device.
- That a record has not been copied. A QR can be shown for a different device.

### 9.2 Primitives (fixed; no substitution)

- Signature: Ed25519 per RFC 8032 (pure Ed25519, not Ed25519ph/ctx), 32-byte
  public key, 64-byte signature, deterministic signing.
- Verification MUST use strict verification (reject non-canonical S and
  small-order/weak keys). Rust: `ed25519-dalek` `verify_strict`.
- Digest: SHA-256.
- Text encoding: base64url, RFC 4648 section 5, NO padding.
- Implementers MUST NOT implement any primitive themselves.

### 9.3 The record

`PassportRecord` is the set of fields below. It is the ONLY input to signing.

Signer: `signer_public_key: [u8; 32]`

Provenance:
- `engine_version: String`
- `region: String` (two uppercase ASCII letters, e.g. `KE`)
- `pack_version: String`
- `pack_digest: [u8; 32]` (SHA-256 of the exact pack file bytes)
- `issued_day: u32` (whole days since 1970-01-01 UTC)

Inputs:
- `class_id: String`
- `condition: Condition`
- `confidence_bp: u16`
- `swollen_battery_bp: Option<u16>`

Decision:
- `disposition: Disposition`
- `value_minor: i64` (MUST be >= 0)
- `currency: String` (three uppercase ASCII letters)
- `hazards: Vec<HazardCode>` (strictly ascending by code, no duplicates)
- `reason: ReasonCode`

Deliberately EXCLUDED from the record: location, destinations, photos, user
identifiers, free-text, and any sub-day timestamp. `destinations` depend on
location and therefore cannot be re-derived or signed without leaking it.

String rules: `class_id` matches `[a-z0-9_]{1,64}`. `engine_version` and
`pack_version` match `[0-9A-Za-z._+-]{1,32}`. All strings are ASCII, so no
Unicode normalization is ever needed.

### 9.4 Canonical byte encoding (the signed message)

The message is the concatenation below, in exactly this order. Integers are
big-endian. `str` is one length byte (N, 1..=64 unless stated) followed by N
ASCII bytes. There is no padding, no optional whitespace, and no alternative
encoding of any value.

| # | Field | Encoding |
|---:|---|---|
| 0 | domain tag | the 17 ASCII bytes `fundi.passport.v1` |
| 1 | signer_public_key | 32 raw bytes |
| 2 | engine_version | `str` |
| 3 | region | 2 raw ASCII bytes |
| 4 | pack_version | `str` |
| 5 | pack_digest | 32 raw bytes |
| 6 | issued_day | u32 |
| 7 | class_id | `str` |
| 8 | condition | u8 code (9.5) |
| 9 | confidence_bp | u16, MUST be <= 10000 |
| 10 | swollen present flag | u8: 0 = absent, 1 = present (any other value invalid) |
| 11 | swollen_battery_bp | u16 (<= 10000), present ONLY if flag = 1 |
| 12 | disposition | u8 code (9.5) |
| 13 | value_minor | i64 two's complement (decoder rejects negatives) |
| 14 | currency | 3 raw ASCII bytes |
| 15 | hazard count | u8, MUST be <= 16 |
| 16 | hazards | one u8 code each, strictly ascending |
| 17 | reason | u8 code (9.5) |

The decoder MUST consume the message exactly (trailing bytes are an error) and
MUST pass the canonical re-encode check in 9.7 step 6.

### 9.5 Enum code registries

Codes are append-only. A code is never renumbered, reused, or removed within
format v1. Code 0 is reserved and invalid. An unknown code is an error, never
a default.

- Condition: `PowersOn=1`, `MinorFault=2`, `Dead=3`, `Damaged=4`
- Disposition: `Repair=1`, `HarvestParts=2`, `MetalRecovery=3`, `Hazardous=4`,
  `NeedMorePhotos=5`
- HazardCode: `SwollenLithiumBattery=1`
- ReasonCode: `BatterySwelling=1`, `RegionalHazardClass=2`, `LowConfidence=3`,
  `UnknownClass=4`, `RepairBeatsParts=5`, `PartsBeatScrap=6`,
  `SafeMetalRecovery=7`

### 9.6 Envelope and text form

- `envelope = message || signature` (`signature` = Ed25519 over `message`, 64 bytes)
- `text form = "FUNDI1." || base64url(envelope)`

The text form is what the QR code contains. Limits: `MAX_ENVELOPE_BYTES = 512`.
The verifier MUST check the text length against the limit BEFORE decoding.
Both implementations MUST emit identical text for identical input and key.

### 9.7 Verification procedure (evaluate in this order; fail closed)

1. Text starts with `FUNDI1.` and is within the length cap; base64url is
   strict (alphabet only, no padding, no whitespace). Else `MalformedEnvelope`.
2. Decoded length is >= `MIN_ENVELOPE_BYTES` (computed from the fixed fields)
   and <= `MAX_ENVELOPE_BYTES`. Else `MalformedEnvelope`.
3. Split: final 64 bytes are the signature; the rest is the message.
4. Domain tag: if the message begins with `fundi.passport.v` but is not
   exactly `fundi.passport.v1` -> `UnsupportedVersion`. If it does not begin
   with that prefix -> `MalformedEnvelope`.
5. Decode the message strictly per 9.4/9.5. Any violation (length, charset,
   unknown code, bp > 10000, negative value, unsorted or duplicate hazards,
   bad flag, trailing bytes) -> the matching typed error in 9.8.
6. Canonical check: re-encode the decoded record; the bytes MUST equal the
   received message exactly. Else `NonCanonical`.
7. Signature: strict-verify with `signer_public_key` over `message`.
   Else `BadSignature`.
8. Level 2 (only when the caller supplies a region pack):
   a. If pack.region != record.region or pack.version != record.pack_version
      -> Verified, assurance `IntegrityOnly(PackNotAvailable)`.
   b. If SHA-256(pack file bytes) != record.pack_digest -> `PackMismatch`.
   c. If record.engine_version != the verifier's engine version
      -> Verified, assurance `IntegrityOnly(EngineVersionDiffers)`.
   d. Re-run `assess` on `{ class_id, confidence_bp, swollen_battery_bp,
      condition, location: None }` with that pack, and compare ONLY
      `{ disposition, value_minor, currency, hazards, reason }` with the
      record. Any difference -> `RecomputeMismatch`.
   e. Otherwise Verified, assurance `IntegrityAndDecision`.
   With no pack supplied -> Verified, assurance `IntegrityOnly(PackNotAvailable)`.

No field of the record may influence any decision (including which branch of
this procedure runs) before step 7 succeeds, except the structural parsing in
steps 3 to 6.

### 9.8 Error and outcome types

`CustodyError`:
`MalformedEnvelope`, `UnsupportedVersion`, `FieldTooLong`, `InvalidCharset`,
`UnknownEnumCode`, `InvalidFlag`, `ValueOutOfRange`, `NegativeValue`,
`HazardsNotCanonical`, `TrailingBytes`, `NonCanonical`, `BadSignature`,
`PackMismatch`, `RecomputeMismatch`.

`VerifyOutcome::Verified { record, assurance }`

`assurance = IntegrityOnly(NotRederivedReason) | IntegrityAndDecision`

`NotRederivedReason = PackNotAvailable | EngineVersionDiffers`

The UI shows a positive result ONLY for `Verified`. Every error, thrown
exception, or unexpected state is shown as NOT VERIFIED. The UI never shows a
generic success on failure.

### 9.9 Purity and key handling

- Signing and verification are pure functions of their arguments. They MUST
  NOT read a clock, a random source, the network, or the filesystem.
- `issued_day` is supplied by the caller (frontend computes it from the
  device clock).
- Key generation is NOT in the engine. The caller supplies a 32-byte seed
  drawn from a cryptographically secure source (browser
  `crypto.getRandomValues`). The Rust boundary function zeroizes the seed
  copy and the signing key after use. Seeds are never logged or serialized.
- The seed is persisted only on the issuing device, in IndexedDB. A
  "reset identity" action deletes it and creates a new one.

### 9.10 Privacy

The record contains no name, no location, no photo, and no precise time. The
public key links all passports issued by one installation. This is documented
in the README, and the app offers "reset identity" to break that link.

### 9.11 Test requirements

- Known-answer vectors in `fixtures/custody.json`, generated ONLY by
  `scripts/gen_custody_vectors.py` from the Python reference, then consumed
  by both Python and Rust tests with exact byte equality on message,
  signature, and text form.
- Primitive sanity: include RFC 8032 section 7.1 test vector 1 against the
  chosen libraries in both languages.
- Exhaustive tamper test: for one valid envelope, flip EACH single bit at
  EACH byte position; verification MUST NEVER return `Verified`.
- Truncation at every length, and extension by one byte, MUST never verify.
- Negative cases: wrong domain, version "v2", unknown enum codes, flag = 2,
  bp = 10001, negative value, unsorted hazards, duplicate hazards, wrong
  pack digest, recompute mismatch, engine version differs.
- Properties: decode(encode(r)) == r; verify(sign(r)) is Verified for every
  valid r; encode is injective across the valid domain.

### 9.12 Versioning

Any change to the field order, an encoding, or the meaning of a code requires
a new domain tag (`fundi.passport.v2`). v1 verifiers MUST report
`UnsupportedVersion` for it. Adding enum codes is allowed within v1 only if
older verifiers are acceptable failing closed on them.
