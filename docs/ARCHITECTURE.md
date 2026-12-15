# Architecture

Fundi separates capture, machine-learning inference, deterministic policy,
regional facts, and presentation. The browser performs local inference with
ONNX Runtime Web and sends the resulting request plus a versioned region pack
to the **Rust `salvage-engine` compiled to WebAssembly**. The Python engine is
an independent reference implementation and the optional FastAPI server uses
that reference for integration checks. Neither API nor network access is
required to create a passport after the app, models, WASM module, and pack have
been cached.

## Runtime sequence

1. A user captures one device photo and chooses its observed condition.
2. Browser preprocessing scales the frame to the detector input size.
3. YOLOv8n ONNX detection is decoded and filtered with class-aware NMS.
4. A detected battery crop is classified by the battery ONNX model.
5. Model confidence values are validated and converted to integer basis points
   once at the boundary.
6. The browser passes the request and active pack to Rust WASM.
7. The engine returns reason/hazard codes, integer minor-unit value, and up to
   three compatible destinations.
8. The UI localizes codes, formats money using the pack locale, and maps only
   the coordinates present in the pack.

## Trust boundaries

- Camera pixels, ONNX tensors, and detector class IDs are untrusted inputs.
  The browser validates shapes, finite probabilities, and class indexes.
- Region packs are checked against JSON Schema and semantic invariants before
  API distribution or engine use.
- The Rust engine validates all request and pack values again before rules.
- Integer arithmetic is used for all monetary and basis-point comparisons.
- Partner coordinates are supplied by the active region pack; no geocoder or
  invented directory entries are used.

## Offline lifecycle

The service worker caches the app shell and caches model, WASM, region-pack,
and map-tile assets after successful fetch. Region packs use stale-while-
revalidate semantics. Previously visited OpenStreetMap tiles may be available
offline, subject to the tile provider's usage policy. Missing model files or
WASM cause a visible error; there is no alternate decision engine or fabricated
model prediction.

## Optional service

FastAPI exposes `/health`, `/v1/regions`, `/v1/regions/{code}/pack`, and
`/v1/assess`. The assessment route exists for integration tests and reference
comparisons; the browser does not call it during the local-only flow.
