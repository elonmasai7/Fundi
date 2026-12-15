/** Strict bridge to Rust WebAssembly; missing exports never trigger a different engine. */

import initWasm, {
  assess_json,
  issue_passport,
  public_key_from_seed,
  verify_passport,
} from "./wasm/salvage_engine.js";

import type { AssessRequest, Passport, RegionPack } from "./types";

let initialized = false;

/** Initialize the compiled Rust WASM module exactly once per application session. */
export async function initializeEngine(): Promise<void> {
  if (initialized) return;
  await initWasm("/wasm/salvage_engine_bg.wasm");
  initialized = true;
}

/** Report whether the Rust module is already loaded without initiating network access. */
export function isEngineInitialized(): boolean {
  return initialized;
}

/** Call Rust with a validated request and active region pack and parse its JSON output. */
export async function assessWithWasm(request: AssessRequest, pack: RegionPack): Promise<Passport> {
  await initializeEngine();
  const response = JSON.parse(assess_json(JSON.stringify({ request, pack })) as string) as unknown;
  if (isEngineError(response)) throw new Error(`Assessment failed: ${response.error}`);
  if (!isPassport(response)) throw new Error("Rust engine returned an invalid passport response");
  return response;
}

/** Derive the public part of the installation identity without exposing the seed. */
export async function publicKeyFromWasm(seed: Uint8Array): Promise<Uint8Array> {
  await initializeEngine();
  return public_key_from_seed(seed);
}

/** Issue an Ed25519-signed passport using the exact pack bytes and caller issue day. */
export async function issuePassportWithWasm(
  request: AssessRequest,
  packBytes: Uint8Array,
  seed: Uint8Array,
  issuedDay: number,
): Promise<string> {
  await initializeEngine();
  return issue_passport(request, packBytes, seed, issuedDay);
}

/** Verify a signed passport with Rust; the optional pack is always supplied from cache. */
export async function verifyPassportWithWasm(
  text: string,
  packBytes: Uint8Array | undefined,
  engineVersion: string,
): Promise<unknown> {
  await initializeEngine();
  return verify_passport(text, packBytes, engineVersion);
}

function isEngineError(value: unknown): value is { error: string } {
  return typeof value === "object" && value !== null
    && "error" in value && typeof value.error === "string";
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
