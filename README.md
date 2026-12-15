# Fundi — Offline-first electronic-device disposition

<p align="center">
  <img src="app/public/fundi-logo.png" alt="Fundi logo" width="156" />
</p>

<p align="center"><strong>A safer next step for electronics.</strong><br />Turn a device photo into a localised Disposition Passport, with device identity, recommended handling, indicative value, hazards, and suitable destinations.</p>

Source repository: [github.com/elonmasai7/Fundi](https://github.com/elonmasai7/Fundi).

Fundi is an offline-first Progressive Web App (PWA) prototype for responsible end-of-life electronics handling. Its intended flow is to capture a device photo, run computer-vision models locally in the browser, send a typed request to a deterministic rules engine compiled to WebAssembly, and present a Disposition Passport using the currently selected region pack.

The repository includes a **Rust decision engine** (`engine-rs/`, crate name `salvage-engine`) and a pure-Python reference engine (`engine_py/`). Both engines use the same JSON fixtures as their parity contract. The optional FastAPI service distributes region packs and exposes the Python reference implementation for integration testing; it is not required for the browser's local decision flow.

> **Prototype, data, and safety notice**
>
> The included Kenya (`KE.json`) and Germany (`DE.json`) region packs are labelled `illustrative`. Their prices are test inputs, not verified market quotations. Both packs currently have empty partner directories, so they do not identify actual collection, repair, or hazardous-waste destinations. The repository does not include trained ONNX model weights or a calibrated production confidence threshold. A model prediction is not a safety inspection, certification, or legal determination. Never handle, charge, puncture, dismantle, or put a swollen lithium battery in ordinary waste; use an approved hazardous-waste route and follow local authority guidance.

## Project snapshots

The snapshots below document the current interface layout. They are UI previews, not evidence of trained-model performance or a live partner directory. The example passport was calculated by the Python reference engine using the included illustrative Kenya pack.

### Desktop — capture screen

![Fundi desktop capture screen](docs/snapshots/home-desktop.png)

### Desktop — example Disposition Passport

![Fundi example passport](docs/snapshots/passport-example.png)

Example request: `smartphone`, `confidence_bp = 8500`, `condition = Dead`, no battery-swelling score, no user location. The Python engine returns `HarvestParts`, `value_minor = 187000` (KES 1,870.00 under the `en-KE` currency format), `PartsBeatScrap`, and no destinations because the sample pack has no partners. The value is illustrative only.

### Mobile — capture screen

![Fundi mobile capture screen](docs/snapshots/home-mobile.png)

These are static interface-preview renders based on the current page structure, copy, and visual palette; they are not browser-captured screenshots or interactive recordings. Their generator is `scripts/render_snapshots.py`. To regenerate them, install Pillow (`python -m pip install Pillow==11.0.0`) and run `PYTHONPATH=engine_py python scripts/render_snapshots.py`. No trained model files are needed to render the previews.

## Contents

| Path | Responsibility |
| --- | --- |
| `app/` | TypeScript, React, Vite PWA, camera capture, ONNX Runtime Web, Rust WASM bridge, offline signed-passport verifier, i18n, service worker, and Leaflet destination map. |
| `engine-rs/` | Native Rust and WebAssembly decision engine, typed domain model, validation, rules, geography, parity tests, property tests, and benchmark. |
| `engine_py/` | Pure-Python reference engine, signed-passport reference implementation, and tests. |
| `backend/` | FastAPI + Pydantic v2 endpoints for health, versioned region packs, and reference assessment. |
| `ml/` | Dataset conversion, YOLOv8n and battery-classifier training, ONNX export/quantization, evaluation, and synthetic pipeline smoke test. |
| `regions/` | Region-specific configuration examples for Kenya and Germany. |
| `schemas/` | JSON Schema for region packs. |
| `fixtures/cases.json` | Shared engine-parity cases consumed by Python and Rust tests. |
| `fixtures/packs.json` | Shared region-pack data for the parity cases. |
| `fixtures/custody.json` | Generated signed-passport known-answer vectors shared by Python and Rust. |
| `docs/CUSTODY.md` | Signed-passport threat model, claims, privacy, and manual verification procedure. |
| `docs/` | Architecture, engine contract, decisions, dataset notes, evaluation status, region-pack guidance, and project snapshots. |
| `scripts/` | Bootstrap, local run, schema validation, parity, snapshot rendering, and full-check commands. |
| `.github/workflows/ci.yml` | CI checks for schema, Rust, Python, frontend, ML smoke, engine parity, and signed-passport custody parity. |

## Quick start

### Requirements

The complete development toolchain is:

- Linux or another supported development environment.
- Python **3.11**.
- Rust stable (the crate declares Rust 1.78 as its minimum version), with `rustfmt`, `clippy`, and the `wasm32-unknown-unknown` target.
- `wasm-pack` for the browser bridge.
- Node.js **20+** and npm.
- Python packages and Node packages installed by the bootstrap script.
- For ML training/export, the pinned packages in `ml/requirements.txt`, a compatible PyTorch environment, and a user-supplied licensed dataset.

### Install the development dependencies

```bash
git clone https://github.com/elonmasai7/Fundi.git fundi
cd fundi
./scripts/bootstrap.sh
```

The bootstrap script creates `.venv`, installs the Python development and backend dependencies, installs the frontend dependencies, adds the WebAssembly Rust target, and installs `wasm-pack` if it is missing. It does not download datasets or model weights.

### Run checks

```bash
make check
```

The aggregate target runs region schema validation, Python lint/type-check/tests, Rust formatting/lint/tests/native build, Rust parity, WASM build, frontend lint/type-check/tests/build, and the ML Python compile check. Requirements and tools must be installed first.

### Build the WASM bridge

```bash
make wasm
```

This compiles `engine-rs/` for the web and copies the generated `.wasm` file into `app/public/wasm/`. The generated bindings and binary are build artifacts and are not committed as source files.

### Start the local services

```bash
./scripts/run_local.sh
```

The script starts:

- Vite frontend: `http://localhost:5173`
- FastAPI service: `http://localhost:8000`

The FastAPI service is optional for local inference and assessment. The frontend's pack configuration and service-worker asset paths are same-origin; use the API when testing the region-pack distribution endpoint or the reference assessment endpoint.

> Camera access requires a secure browser context: use `localhost` during development or HTTPS in a deployed environment. Allow camera access when prompted.

## How the product flow works

1. **Choose a region and condition.** The frontend loads a versioned JSON region pack. Region-dependent values, confidence thresholds, battery-swell threshold, hazard classes, currency, locale, and partner entries are data, not code constants.
2. **Capture a device photo.** The camera hook acquires a media stream and the capture module preprocesses a frame in the browser.
3. **Detect a device.** ONNX Runtime Web runs the exported YOLOv8n detector locally. The inference pipeline applies non-maximum suppression (NMS) and prepares a battery crop when available.
4. **Classify battery state.** The battery classifier supplies the optional swollen-battery confidence used by the assessment request.
5. **Build a typed request.** Model floats are converted at the boundary to integer basis points. The rules engine receives the request and active region pack.
6. **Apply deterministic rules.** The Rust engine compiled to WASM returns a typed, JSON-compatible result. If WASM fails to load, the UI displays an error and does not quietly switch to a different decision implementation.
7. **Present the passport.** The interface localises disposition, reason, and hazard codes in English or Kiswahili, formats money using the region pack's locale/currency, and lists only destinations supplied by that pack.
8. **Continue offline.** The service worker caches the app shell, active region pack, and model/WASM paths. Pack updates use stale-while-revalidate behavior. Previously fetched map tiles may be available from browser cache; a complete offline tile archive is not bundled.

## Architecture

```mermaid
flowchart TD
  A[Device photo] --> B[Browser preprocessing]
  B --> C[YOLOv8n ONNX detector]
  C --> D[NMS and detected-device crop]
  D --> E[Battery ONNX classifier]
  E --> F[Validated AssessRequest]
  G[Versioned region pack] --> F
  F --> H[Rust salvage-engine compiled to WASM]
  H --> I[Disposition Passport]
  I --> J[Localised UI and destination markers]
  K[Service worker] --> L[Cached app, models, WASM, region pack]
  L --> B
  M[Optional FastAPI service] -. pack updates / reference assessment .-> G
  N[Python reference engine] -. parity verification .-> H
```

### Component responsibilities

- **Frontend:** handles camera permission and capture, preprocesses image tensors, runs on-device inference, converts model outputs at the boundary, loads WASM, localises result codes, and formats the passport.
- **Rust engine:** owns the canonical production decision implementation. It has no region-specific constants and no network or filesystem I/O in decision logic.
- **Python engine:** mirrors Rust behavior, makes the rules testable from the backend, and is used as the reference adapter for API tests.
- **Backend:** validates region-pack JSON against the schema and exposes read-only pack endpoints with ETag/cache headers. `POST /v1/assess` calls the Python reference engine.
- **Region packs:** supply data that differs by jurisdiction. A new jurisdiction or new local partner should not require modifying engine rules.
- **ML pipeline:** transforms documented annotation data, trains models, exports ONNX artifacts, checks quantized outputs against float outputs, and writes measured evaluation results.

## Decision-engine contract

The complete normative contract is in [`docs/ENGINE_SPEC.md`](docs/ENGINE_SPEC.md). It defines request and pack validation, output codes, integer arithmetic, destination selection, and rule precedence.

### Rule precedence

Rules are evaluated in this exact order; the first match wins:

1. Validate the request and region pack. Invalid input returns a typed error.
2. If `swollen_battery_bp` is at or above the pack's swelling threshold, return `Hazardous` with `SwollenLithiumBattery` and `BatterySwelling`. Safety overrides confidence and price.
3. If the device class is in `extra_hazard_classes`, return `Hazardous` with `RegionalHazardClass`.
4. If confidence is below `min_confidence_bp`, return `NeedMorePhotos` with `LowConfidence`.
5. If the class has no price entry, return `MetalRecovery` with `UnknownClass` and zero value.
6. Select a path from device condition: `PowersOn` or `MinorFault` → `Repair`; `Dead` → `HarvestParts`; `Damaged` → `MetalRecovery`.
7. Apply the confidence factor to the selected base value using integer arithmetic and the specified rounding.
8. Filter destinations by accepted class and compatible partner kind, calculate distance when location is supplied, sort deterministically, and return at most three.

### Numeric and validation guarantees

- Money is a signed 64-bit integer in the region currency's minor units; it is never compared as a float.
- Confidence and thresholds are integer basis points (`0..=10000`). Model confidence is converted once at the application boundary.
- A NaN or out-of-range confidence input is rejected rather than clamped.
- Geographic coordinates are range-checked. Haversine distance uses the Earth-radius constant defined in the engine spec and returns integer meters.
- Destination ordering is deterministic. When a user location is unavailable, partners are ordered by `partner_id` and the UI labels distance as unavailable.
- A typed error is returned for invalid input. The engines do not accept malformed packs and continue with partial or default data.
- The integer repair-base rounding ambiguity is resolved in [`docs/DECISIONS.md`](docs/DECISIONS.md): integer floor division is used for the repair factor step, followed by the specified round-half-up confidence step.

## Signed Passports: Offline Custody (Format v1)

Fundi defines a versioned, self-contained signed passport format in
[`docs/ENGINE_SPEC.md`, Section 9](docs/ENGINE_SPEC.md#9-custody-signed-passports-format-v1).
The implementation and security boundaries are described in
[`docs/CUSTODY.md`](docs/CUSTODY.md). After the release gates pass and the feature is explicitly enabled, a passport
can be exported as a `FUNDI1.` text envelope for a QR code or pasted text, then
checked locally without an account or network connection. In this repository,
issuance and verification remain disabled by default; `/verify` displays the
release-gate notice until that status changes.

### What a valid signature proves

- **Integrity:** the record bytes are exactly what the holder of the embedded
  Ed25519 public key signed.
- **Decision assurance (Level 2 only):** when the exact identified region-pack
  bytes and matching engine version are available, the decision fields are
  the ones the engine derives from the signed inputs.

### What it does not prove

These limitations are part of the protocol and are displayed in the verifier UI.
A valid signature does **not** prove:

- That the physical device matches the photo or the class claimed.
- Who the signer is. The public key is a pseudonymous per-installation
  identifier, not an identity.
- That the issue date is true. It is self-asserted by the signer's device.
- That a record has not been copied. A QR can be shown for a different device.

The signature proves record integrity, not physical inspection, device identity,
ownership, or the signer's legal authority. A copied QR remains a copied QR;
format v1 does not bind the record to a physical object.

### Format and privacy

Format v1 uses pure Ed25519 signatures (RFC 8032), SHA-256 pack digests, and
strict unpadded Base64URL encoding. The signed message has a fixed field order,
integer endianness, ASCII constraints, and append-only enum registries. Rust
uses `ed25519-dalek` strict verification; Python uses the `cryptography`
Ed25519 implementation. Cryptographic primitives are delegated to these
maintained libraries; Fundi does not implement cryptography itself.

The record deliberately excludes location, destinations, photos, user
identifiers, free text, and sub-day timestamps. The public key is stable for one
browser installation, so passports from that installation can be linked. When
custody is enabled, the **Reset signing identity** action deletes the local
IndexedDB seed and creates a new pseudonymous identity for future passports.
Existing passports remain verifiable under their original public keys.

The seed-generation implementation uses browser `crypto.getRandomValues` and
persists the seed only in IndexedDB. If secure randomness or IndexedDB is
unavailable, issuing is disabled; the app must not silently use an unsaved key.
When the release gate is opened, the verifier accepts pasted text or a camera
scan, checks the signature locally through the Rust/WASM verifier, and may
re-derive decision fields from a matching cached region pack. The verification
path makes no network request.

### Verification outcomes

- **Unaltered — decision re-derived:** signature, exact pack digest, region,
  pack version, engine version, and recomputed decision fields all match. The
  verifier reads only the exact `/regions/{region}/{pack_version}.json` entry
  in the service-worker cache; it never fetches a pack during verification.
- **Unaltered — decision not re-derived:** signature is valid, but the exact
  pack is unavailable or the verifier uses a different engine version. The UI
  states why it cannot re-derive the decision.
- **NOT VERIFIED:** malformed input, unsupported version, invalid signature,
  digest mismatch, recomputation mismatch, exceptions, or unexpected verifier
  results. Only the explicit `Verified` result can produce a positive state.

### Release gate and verification tests

Signed-passport issuance and verification are **disabled by default** with
`VITE_FUNDI_CUSTODY_ENABLED=false` (also set to `false` in the Render Blueprint).
Do not enable the feature until the full Python, Rust formatting/clippy/native
build/tests, WASM build, frontend lint/typecheck/tests/build, deterministic
vector regeneration, cross-language parity, and exhaustive tamper tests pass
in CI. The Python `cryptography` Ed25519 API does not expose a `verify_strict` mode.
A negative probe against the pinned local `cryptography`/OpenSSL backend accepted
an identity (small-order) public-key signature. Rust uses the required
`ed25519-dalek::verify_strict`, but the Python reference verifier does not yet
meet the same weak-key rejection requirement. This is a documented constraint
conflict, not a passing gate. The current development environment also could
not run Rust or install the frontend dependency tree. The disabled default is
intentional; see [D-015](docs/DECISIONS.md#d-015--python-ed25519-strict-verification-limitation-release-blocker).

The generated known-answer fixture is maintained by:

```bash
PYTHONPATH=engine_py python scripts/gen_custody_vectors.py
PYTHONPATH=engine_py pytest -q engine_py/tests/test_custody.py engine_py/tests/test_custody_properties.py
cargo test --manifest-path engine-rs/Cargo.toml --test custody_parity --test custody_tamper --test custody_negative --test custody_properties
```

The full normative record fields, canonical bytes, enum codes, limits, error
registry, and verification order are in Section 9 of the engine specification.
Do not alter the format or its code assignments without introducing a new
versioned domain tag.

## Region packs

The schema is [`schemas/region_pack.schema.json`](schemas/region_pack.schema.json). Each pack contains:

- `region`, `version`, ISO 4217 `currency`, BCP 47 `locale`, and `data_status`.
- `prices`: class-specific resale, parts, and scrap values in integer minor units.
- `partners`: a unique ID, name, service kind, coordinates, and accepted class IDs.
- `rules`: minimum confidence, swelling threshold, repair-value factor, and regional hazard classes.

The current packs are intentionally conservative:

| Pack | Currency | Locale | Status | Listed partners |
| --- | --- | --- | --- | ---: |
| `regions/KE.json` | KES | `en-KE` | illustrative | 0 |
| `regions/DE.json` | EUR | `de-DE` | illustrative | 0 |

To add or change a region, update its JSON file and validate it:

```bash
python scripts/validate_packs.py
```

Before setting `data_status` to `verified`, a region maintainer must source and review market prices, partner identity and location, accepted equipment classes, service capability, hazard rules, and the relevant local legal requirements. The project does not infer this information.

Further guidance: [`docs/REGION_PACKS.md`](docs/REGION_PACKS.md).

## Machine-learning pipeline

The initial detector categories are defined in [`ml/data/classes.yaml`](ml/data/classes.yaml): smartphone, laptop, tablet, router, charger, TV board, battery pack, and small appliance.

The ML scripts are command-line programs with seeded configuration and logged outputs:

1. `ml/data/prepare.py` converts a documented JSONL annotation layout to YOLO format and creates deterministic train/validation/test splits.
2. `ml/train_detector.py` trains the YOLOv8n detector.
3. `ml/train_battery.py` trains the battery-state classifier.
4. `ml/export_onnx.py` exports and quantizes ONNX models, then compares quantized and float outputs using caller-provided sample tensors.
5. `ml/evaluate.py` computes the requested detector metrics and writes the evaluation report from measured outputs.
6. `ml/smoke_pipeline.py` exercises the training/export wiring against a tiny synthetic dataset; synthetic results are not product metrics.

Install ML dependencies and read the dataset notes before running training:

```bash
python -m pip install -r ml/requirements.txt
cat docs/DATASET.md
cat ml/README.md
```

Example commands and accepted data layouts are documented in [`ml/README.md`](ml/README.md). **Raw data, trained weights, and exported ONNX files are deliberately not included in this ZIP.** Only use datasets with clear redistribution/training permissions. Do not report synthetic smoke-test results as real-world accuracy.

## Backend API

Run locally with `./scripts/run_local.sh`, or run the service independently from the repository root:

```bash
PYTHONPATH=engine_py:backend uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

The service exposes:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness and service status. |
| `GET` | `/v1/regions` | Available region codes. |
| `GET` | `/v1/regions/{code}/pack` | Region-pack JSON with ETag and cache headers. |
| `POST` | `/v1/assess` | Validated reference assessment through the Python engine. |

The service uses strict Pydantic models, JSON Schema validation for pack data, typed problem details for errors, environment-based CORS configuration, and structured request logging. Do not expose a public deployment with permissive CORS or unreviewed region data.

## Deploy on Render

A root-level [`render.yaml`](render.yaml) Blueprint configures both Fundi services from one repository: the Vite PWA as a Static Site and the FastAPI service as a Python Web Service. The detailed deployment instructions, environment-variable setup, service commands, endpoint URLs, and free-tier limitations are in [`docs/RENDER_DEPLOYMENT.md`](docs/RENDER_DEPLOYMENT.md).

To deploy, push the complete repository to GitHub, then choose **New → Blueprint** in Render and connect the repository. During the initial setup, supply `FUNDI_CORS_ORIGINS` using the exact Static Site origin (for example `https://fundi-web.onrender.com`) and optionally `http://localhost:5173`.

The API is deployed alongside the PWA, but the current frontend still loads its checked-in region packs from its own `/regions/` assets. The API is not yet wired into the frontend. The Blueprint also does not train ONNX models or compile Rust WASM; those artifacts must be produced using the documented project toolchain before a complete photo-inference flow is available.

Render Free web services spin down after 15 minutes of inactivity and may take about a minute to restart. Treat the free API deployment as a demo/staging environment, not a production availability commitment.

## Frontend details

- React + TypeScript strict mode, bundled by Vite.
- ONNX Runtime Web uses browser-side inference; model artifacts are expected at `app/public/models/detector.onnx` and `app/public/models/battery.onnx`.
- The Rust WASM package is built into the app's WASM output directory by `make wasm`.
- The service worker caches the app shell, logo/PWA icons, selected region pack, model paths, and WASM path. Missing optional assets are not represented as available.
- English (`en`) and Kiswahili (`sw`) are shipped in `app/src/i18n.ts`. All result reason, disposition, and hazard codes are localised by code key.
- The destination map uses Leaflet and renders only locations in the active region pack. No real partner pins are shipped because the example pack has no verified destination data.
- Camera and geolocation permission failures are surfaced to the user. Photos are processed by the local assessment flow and are not uploaded by it.

## Test and quality commands

From the repository root:

```bash
# Validate every region pack against the JSON Schema
python scripts/validate_packs.py

# Python lint, strict typing, reference-engine and API tests
ruff check engine_py backend scripts ml
mypy --strict engine_py/fundi_engine backend/app scripts/validate_packs.py scripts/check_parity.py
PYTHONPATH=engine_py:backend pytest -q engine_py/tests backend/tests

# Python side of the shared fixture parity suite
python scripts/check_parity.py

# Rust format, lint, tests, and native build
cargo fmt --manifest-path engine-rs/Cargo.toml -- --check
cargo clippy --manifest-path engine-rs/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path engine-rs/Cargo.toml
cargo build --manifest-path engine-rs/Cargo.toml --release

# Frontend lint, type-check, tests, and production build
cd app
npm run lint
npm run typecheck
npm run test -- --run
npm run build
cd ..

# Aggregate local gate
make check
```

`fixtures/cases.json` is the single source of truth for parity tests. Rust and Python both read the same fixture file and assert exact serialized outputs. The property tests check safety precedence, non-negative output value, and destination count/order invariants.

## Branding and static assets

The official user-supplied logo is stored at `app/public/fundi-logo.png`. The application header uses this file, and the PWA/browser icon variants are generated from it:

- `app/public/fundi-logo.png` — full-resolution supplied logo.
- `app/public/fundi-icon-192.png` and `fundi-icon-512.png` — installable PWA icons.
- `app/public/favicon.png` — browser favicon.
- `app/public/apple-touch-icon.png` — iOS home-screen icon.

If the mark is updated in the future, replace the master logo and regenerate the derived icon sizes from that approved file. Avoid drawing a different placeholder mark into components.

## Security, privacy, and operational safety

- Keep secret keys, signing credentials, and production URLs out of source control. Backend runtime configuration is environment-driven.
- Serve the application over HTTPS in production; camera access is restricted by browsers to secure contexts.
- Treat image files, model predictions, location, and region-pack data as untrusted external inputs and validate them at boundaries.
- Do not send device photos to the backend in the current local-only assessment design.
- Only use verified region packs for public operational use. Require human review for partner, pricing, and hazard-rule updates.
- Treat a possible swollen-battery result conservatively. The classifier is only an aid and must not be promoted as a definitive safety detector without appropriate independent validation.
- Use an approved local hazardous-waste route and current local authority guidance for dangerous or damaged batteries.

## Current limitations and release checklist

This repository is an engineering prototype, not a public-ready recycling directory. Before a public pilot:

- Train and independently validate the detector and battery classifier with a documented, licensed, representative dataset.
- Select and document the confidence threshold from measured calibration results.
- Test quantized model behavior on representative images and supported mobile devices.
- Build and test the Rust WASM bridge and ONNX files on the target deployment browsers.
- Populate region packs with audited prices, validated partners, coordinates, services, and jurisdiction-specific hazard guidance.
- Provide suitable offline map coverage if the pilot requires navigation without network access.
- Complete security, accessibility, privacy, and user-safety reviews.
- Replace this prototype's illustrative values and sample UI screenshot with verified rollout data only after those checks are complete.

No model accuracy, impact, throughput, or deployment-readiness metric is claimed by this repository. Unmeasured metrics belong in the evaluation report as `TODO(measure)` until they are produced by the documented scripts.

## License

This project is provided under the MIT License. See [`LICENSE`](LICENSE).
