# Decisions

## D-001 — Illustrative regional data

The supplied specification requires complete `KE.json` and `DE.json` packs but
provides no verified market prices, partner directory, or legal hazard rules.
The packs therefore contain explicitly illustrative prices and no named
partners. `data_status` is `illustrative`. This avoids inventing real-world
businesses or presenting test values as verified market information.

## D-002 — Unknown device class

A non-empty unknown `class_id` is accepted at the request boundary and follows
rule 5 (`UnknownClass`). It is distinct from an empty or malformed class ID,
which is invalid input.

## D-003 — Region-pack schema versioning

The first pack shape is versioned by its `version` field and a repository JSON
Schema. No network schema auto-migration is performed: unsupported or invalid
packs fail closed and must be updated deliberately.

## D-004 — Partner list may be empty

A valid pack may contain zero partners. Assessment remains deterministic and
returns an empty destination list; region onboarding can add verified partners
without changing engine code.

## D-005 — Illustrative app inference contract

The browser expects YOLO-style detector output as documented in
`app/src/inference.ts`. Model artifacts are not bundled and are never replaced
by mock predictions. If artifacts or WASM are missing, assessment stops with a
visible error.

## D-006 — Local-only assessment

The PWA performs inference and decisioning in the browser. The FastAPI service
is optional and serves region packs plus a reference assessment endpoint for
integration testing. It is not required to create a passport offline.

## D-007 — Integer repair-base conversion

The engine contract requires integer minor-unit money but does not state how a
fractional result from `resale_minor * repair_value_factor_bp / 10000` is
rounded before confidence is applied. Both engines use integer floor division
for that intermediate repair base, then apply the explicitly specified
round-half-up confidence adjustment. This avoids introducing floating-point
money and keeps the two implementations identical.

## D-008 — Distance when no origin is supplied

`Destination.distance_m` is required to be an integer in the output contract,
but no distance can be calculated without a user location. Both engines emit
`0` as a sentinel while ordering destinations by `partner_id`; the UI labels
that distance as unavailable. Consumers must not interpret this sentinel as
zero physical distance.

## D-009 — Illustrative partner directory

The region packs contain empty partner arrays. No named local destination or
verified address was supplied, so the prototype does not invent destinations.
A passport can therefore contain zero destinations until a region maintainer
adds verified partners and service scopes.

## D-010 — Model artifact boundary

Trained ONNX models are deliberately not checked into the repository. The ML
scripts accept licensed data supplied by the operator and save generated
artifacts locally. The PWA fails visibly when artifacts are absent instead of
using fabricated predictions. The synthetic smoke pipeline checks training,
export, and quantization wiring only.


## D-011 — Explicit unit newtypes

Confidence values, minor-currency amounts, and distances use distinct Rust
newtypes and Python `NewType` declarations. Their JSON representation remains
a plain integer so the shared fixture contract is unchanged, while code-level
types reduce accidental mixing of basis points, money, and meters.

## D-012 — Signed-passport cryptographic dependencies

Signed passports use only established cryptographic libraries. Python pins
`cryptography==46.0.4` for Ed25519 and uses the standard-library `hashlib`
implementation of SHA-256. Rust pins `ed25519-dalek==2.1.1` for Ed25519 strict
verification, `sha2==0.10.8` for SHA-256, and `zeroize==1.8.1` for clearing
seed copies. The `ed25519-dalek` `zeroize` feature clears each `SigningKey`
secret when the key is dropped; the code explicitly drops it before returning.
`base64==0.22.1` implements strict Base64URL encoding.
`js-sys` and `serde-wasm-bindgen` provide typed browser boundary conversion.
The frontend pins `qrcode==1.5.4` for QR rendering and `jsqr==1.4.0` as the
camera-scan fallback, with their pinned TypeScript definitions. No `rand` or
`getrandom` dependency is added to the decision-engine crate: key generation
belongs to the browser and receives entropy from `crypto.getRandomValues`.

## D-013 — Custody feature remains disabled until all release gates pass

The custody format and implementation are included, but
`VITE_FUNDI_CUSTODY_ENABLED` defaults to `false` in local and Render
configuration. This environment cannot run Rust formatting, clippy, native or
WASM builds, and cannot install the frontend dependency tree. Per the signed-
passport addendum's stop condition, custody must remain disabled until the
complete Python/Rust/WASM/frontend checks, deterministic vector regeneration,
byte-for-byte cross-language tests, and exhaustive tamper tests pass in CI.

## D-014 — Offline verification uses only cached pack bytes

The verifier does not fetch a pack while verifying a passport. It first
validates the envelope and signature, then attempts Level 2 re-derivation only
with a pack already present in the service-worker cache. An absent cache entry
produces an integrity-only assurance. This keeps the verification path usable
in airplane mode and prevents network state from influencing a verification
result.

## D-015 — Python Ed25519 strict-verification limitation (release blocker)

The current PyCA `cryptography` Ed25519 API delegates verification to its
OpenSSL backend and does not expose a `verify_strict` option. A local negative
probe using an identity (small-order) public key and a corresponding forged
Ed25519 signature was accepted by the installed `cryptography==46.0.4` /
OpenSSL 3.5.5 combination. The Rust verifier calls the required
`ed25519-dalek::verify_strict`. However, the mandated Python-only dependency
set does not provide an equivalent strict-verification API, and adding a hand-written curve
check or another cryptographic primitive/library would violate the addendum's
fixed dependency/no-custom-crypto rules. This is an unresolved specification
constraint conflict. The Python verification path must not be represented as
strict or used for production verification until an approved resolution is
made. The PWA custody feature therefore remains disabled by default.

### jsQR TypeScript declarations

The frontend uses `jsqr@1.4.0`, which publishes its own TypeScript declaration
file (`dist/index.d.ts`). Do not add `@types/jsqr`: that separate DefinitelyTyped
package/version is not published on npm and is unnecessary. The import resolves
against the declarations shipped with `jsqr`.
