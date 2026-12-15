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
