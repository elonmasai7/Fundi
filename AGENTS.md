# Agent guidance

- Treat `docs/ENGINE_SPEC.md` as the decision-engine contract. Do not change its
  behavior to match an implementation.
- Region facts belong in versioned `regions/*.json` packs, never in engine
  constants. Keep illustrative and verified data clearly distinguished.
- Keep domain logic pure. Validate untrusted input at boundaries and return
  typed errors; never silently downgrade to an alternate engine.
- Keep Python/Rust parity fixtures in `fixtures/cases.json` and make both
  implementations consume that exact file.
- Avoid fabricated measurements. Use `TODO(measure)` in documentation until a
  script has produced a measured result.
- Run `make check` before committing. Keep changes focused and document
  conservative interpretations in `docs/DECISIONS.md`.

## Phase workflow and custody release gates

Keep the engine contract ahead of implementation. After each phase, run every
relevant formatter, linter, type checker, and test suite; fix all failures
before starting the next phase. Do not commit a phase with a red gate.

1. **Phase 0 — scaffold:** repository layout, toolchain configuration, schemas,
   CI skeleton, agent guidance, and the normative engine specification.
2. **Phase 1 — Python reference:** implement the reference decision engine and
   shared assessment fixtures; pass Python tests and strict typing.
3. **Phase 1b — Python custody:** implement format-v1 signing/verification,
   generate `fixtures/custody.json` only with
   `scripts/gen_custody_vectors.py`, and pass custody/reference tests plus a
   byte-identical second generation run.
4. **Phase 2 — Rust engine:** implement native and WASM decision logic, consume
   shared fixtures, and pass tests, formatting, and clippy.
5. **Phase 2b — Rust custody:** implement the canonical codec, Ed25519 strict
   verification, typed WASM boundary, cross-language vector parity, negative
   cases, and exhaustive tamper tests. Resolve any Python/Rust byte mismatch
   before proceeding.
6. **Phase 3 — backend:** implement FastAPI endpoints and region-pack boundary
   validation; pass API tests.
7. **Phase 4 — ML pipeline:** prove the scripts on the synthetic smoke dataset;
   never invent accuracy or production metrics.
8. **Phase 5 — frontend:** implement PWA capture, inference, localization,
   accessibility, and offline shell; pass lint, type checking, tests, and build.
9. **Phase 5b — frontend custody:** add IndexedDB identity, signed QR export,
   and the offline `/verify` page. Verification must not fetch data and may show
   a positive result only for the Rust verifier's explicit `Verified` outcome.
10. **Phase 6 — release documentation:** finish the README and operational
    docs, regenerate all fixtures, run `make check`, and report every unrun
    gate and measured artifact size honestly.

If signed-passport custody is not fully green at the Phase 5 gate, keep it
behind `VITE_FUNDI_CUSTODY_ENABLED=false`; do not ship a partially validated
signing or verification flow. The README and verifier UI must show the four
protocol non-goals. Any unresolved cryptographic constraint conflict is a
release blocker, not a reason to weaken the format or silently substitute a
primitive.
