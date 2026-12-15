/** Verify signed passports with Rust WASM and region packs already held in Cache Storage. */

import { isEngineInitialized, verifyPassportWithWasm } from "../engine";
import { CUSTODY_ENABLED } from "../features";

export type CustodyErrorCode =
  | "MalformedEnvelope"
  | "UnsupportedVersion"
  | "FieldTooLong"
  | "InvalidCharset"
  | "UnknownEnumCode"
  | "InvalidFlag"
  | "ValueOutOfRange"
  | "NegativeValue"
  | "HazardsNotCanonical"
  | "TrailingBytes"
  | "NonCanonical"
  | "BadSignature"
  | "PackMismatch"
  | "RecomputeMismatch"
  | "VerifierUnavailable";

export interface SignedPassportRecord {
  signer_public_key: number[];
  engine_version: string;
  region: string;
  pack_version: string;
  pack_digest: number[];
  issued_day: number;
  class_id: string;
  condition: string;
  confidence_bp: number;
  swollen_battery_bp: number | null;
  disposition: string;
  value_minor: number | bigint;
  currency: string;
  hazards: string[];
  reason: string;
}

export type VerificationAssurance =
  | { kind: "IntegrityOnly"; reason: "PackNotAvailable" | "EngineVersionDiffers" }
  | { kind: "IntegrityAndDecision" };

export interface VerifiedPassport {
  status: "Verified";
  record: SignedPassportRecord;
  assurance: VerificationAssurance;
}

export class CustodyVerificationError extends Error {
  readonly code: CustodyErrorCode;

  constructor(code: CustodyErrorCode) {
    super(code);
    this.name = "CustodyVerificationError";
    this.code = code;
  }
}

const ENGINE_VERSION = "1.0.0";
const REGION_PATTERN = /^[A-Z]{2}$/;
const VERSION_PATTERN = /^[0-9A-Za-z._+-]{1,32}$/;
const KNOWN_ERRORS: readonly CustodyErrorCode[] = [
  "MalformedEnvelope", "UnsupportedVersion", "FieldTooLong", "InvalidCharset",
  "UnknownEnumCode", "InvalidFlag", "ValueOutOfRange", "NegativeValue",
  "HazardsNotCanonical", "TrailingBytes", "NonCanonical", "BadSignature",
  "PackMismatch", "RecomputeMismatch", "VerifierUnavailable",
];

/** Verify signature integrity first, then use only a matching cached pack for level two. */
export async function verifySignedPassport(text: string): Promise<VerifiedPassport> {
  if (!CUSTODY_ENABLED || !isEngineInitialized()) {
    throw new CustodyVerificationError("VerifierUnavailable");
  }
  const integrityResult = await verifyAtWasm(text, undefined);
  const rawPack = await readCachedPack(integrityResult.record);
  if (!rawPack) return integrityResult;
  return verifyAtWasm(text, rawPack);
}

async function verifyAtWasm(text: string, packBytes: Uint8Array | undefined): Promise<VerifiedPassport> {
  try {
    const result = await verifyPassportWithWasm(text, packBytes, ENGINE_VERSION);
    return parseVerifiedOutcome(result);
  } catch (error) {
    throw new CustodyVerificationError(readErrorCode(error));
  }
}

function parseVerifiedOutcome(value: unknown): VerifiedPassport {
  if (!isObject(value) || value.status !== "Verified" || !isSignedRecord(value.record)) {
    throw new CustodyVerificationError("MalformedEnvelope");
  }
  if (!isAssurance(value.assurance)) throw new CustodyVerificationError("MalformedEnvelope");
  return { status: "Verified", record: value.record, assurance: value.assurance };
}

function isSignedRecord(value: unknown): value is SignedPassportRecord {
  if (!isObject(value)) return false;
  return isByteArray(value.signer_public_key, 32)
    && typeof value.engine_version === "string" && VERSION_PATTERN.test(value.engine_version)
    && typeof value.region === "string" && REGION_PATTERN.test(value.region)
    && typeof value.pack_version === "string" && VERSION_PATTERN.test(value.pack_version)
    && isByteArray(value.pack_digest, 32)
    && isSafeIntegerInRange(value.issued_day, 0, 0xffff_ffff)
    && typeof value.class_id === "string"
    && typeof value.condition === "string"
    && isSafeIntegerInRange(value.confidence_bp, 0, 10_000)
    && (value.swollen_battery_bp === null || isSafeIntegerInRange(value.swollen_battery_bp, 0, 10_000))
    && typeof value.disposition === "string"
    && isNonNegativeI64(value.value_minor)
    && typeof value.currency === "string" && /^[A-Z]{3}$/.test(value.currency)
    && Array.isArray(value.hazards) && value.hazards.every((item) => typeof item === "string")
    && typeof value.reason === "string";
}

function isAssurance(value: unknown): value is VerificationAssurance {
  if (!isObject(value) || typeof value.kind !== "string") return false;
  if (value.kind === "IntegrityAndDecision") return true;
  return value.kind === "IntegrityOnly"
    && (value.reason === "PackNotAvailable" || value.reason === "EngineVersionDiffers");
}

async function readCachedPack(record: SignedPassportRecord): Promise<Uint8Array | undefined> {
  if (typeof caches === "undefined") return undefined;
  const requestUrl = new URL(
    `/regions/${record.region}/${encodeURIComponent(record.pack_version)}.json`,
    window.location.origin,
  );
  try {
    const response = await caches.match(new Request(requestUrl));
    if (!response) return undefined;
    return new Uint8Array(await response.arrayBuffer());
  } catch {
    return undefined;
  }
}

function readErrorCode(error: unknown): CustodyErrorCode {
  if (isObject(error) && typeof error.code === "string"
    && KNOWN_ERRORS.includes(error.code as CustodyErrorCode)) {
    return error.code as CustodyErrorCode;
  }
  return "MalformedEnvelope";
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSafeIntegerInRange(value: unknown, minimum: number, maximum: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value)
    && value >= minimum && value <= maximum;
}

function isNonNegativeI64(value: unknown): value is number | bigint {
  if (typeof value === "bigint") return value >= 0n && value <= 9_223_372_036_854_775_807n;
  return isSafeIntegerInRange(value, 0, Number.MAX_SAFE_INTEGER);
}

function isByteArray(value: unknown, length: number): value is number[] {
  return Array.isArray(value) && value.length === length
    && value.every((item) => isSafeIntegerInRange(item, 0, 255));
}
