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
