/** Strict bridge to the Rust WebAssembly decision engine; never falls back to Python. */

import initWasm, { assess_json } from "./wasm/salvage_engine.js";

import type { AssessRequest, Passport, RegionPack } from "./types";

let initialized = false;

/** Initialize the compiled Rust WASM module exactly once per application session. */
export async function initializeEngine(): Promise<void> {
  if (initialized) return;
  await initWasm("/wasm/salvage_engine_bg.wasm");
  initialized = true;
}

/** Call Rust with a validated request and active region pack and parse its JSON output. */
export async function assessWithWasm(request: AssessRequest, pack: RegionPack): Promise<Passport> {
  await initializeEngine();
  const response = JSON.parse(assess_json(JSON.stringify({ request, pack })) as string) as unknown;
  if (isEngineError(response)) throw new Error(`Assessment failed: ${response.error}`);
  if (!isPassport(response)) throw new Error("Rust engine returned an invalid passport response");
  return response;
}

function isEngineError(value: unknown): value is { error: string } {
  return typeof value === "object" && value !== null && "error" in value && typeof value.error === "string";
}

function isPassport(value: unknown): value is Passport {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.disposition === "string"
    && typeof candidate.value_minor === "number"
    && typeof candidate.currency === "string"
    && Array.isArray(candidate.hazards)
    && typeof candidate.reason === "string"
    && Array.isArray(candidate.destinations)
    && typeof candidate.engine_version === "string";
}
