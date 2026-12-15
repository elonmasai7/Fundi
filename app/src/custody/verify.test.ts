/** Prove passport verification does not make a network request. */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../engine", () => ({
  isEngineInitialized: vi.fn(() => true),
  verifyPassportWithWasm: vi.fn(async (_text: string, packBytes: Uint8Array | undefined) => ({
    status: "Verified",
    record: {
      signer_public_key: Array.from({ length: 32 }, () => 1),
      engine_version: "1.0.0",
      region: "KE",
      pack_version: "1",
      pack_digest: Array.from({ length: 32 }, () => 2),
      issued_day: 20_000,
      class_id: "smartphone",
      condition: "Dead",
      confidence_bp: 9_500,
      swollen_battery_bp: null,
      disposition: "HarvestParts",
      value_minor: 2_000,
      currency: "KES",
      hazards: [],
      reason: "PartsBeatScrap",
    },
    assurance: packBytes
      ? { kind: "IntegrityAndDecision" }
      : { kind: "IntegrityOnly", reason: "PackNotAvailable" },
  })),
}));

let verifySignedPassport: typeof import("./verify")["verifySignedPassport"];
const engine = await import("../engine");

beforeEach(async () => {
  vi.mocked(engine.isEngineInitialized).mockReturnValue(true);
  vi.stubEnv("VITE_FUNDI_CUSTODY_ENABLED", "true");
  vi.resetModules();
  ({ verifySignedPassport } = await import("./verify"));
  vi.stubGlobal("window", { location: { origin: "https://fundi.test" } });
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network must not be used"); }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("offline custody verification", () => {
  it("verifies from embedded key when no matching pack is cached and never fetches", async () => {
    vi.stubGlobal("caches", { match: vi.fn(async () => undefined) });
    const result = await verifySignedPassport("FUNDI1.valid-looking-text");
    expect(result.status).toBe("Verified");
    expect(result.assurance).toEqual({ kind: "IntegrityOnly", reason: "PackNotAvailable" });
    expect(fetch).not.toHaveBeenCalled();
    expect(engine.verifyPassportWithWasm).toHaveBeenCalledTimes(1);
  });

  it("reports verifier unavailable when Rust WASM is not ready", async () => {
    vi.mocked(engine.isEngineInitialized).mockReturnValue(false);
    vi.stubGlobal("caches", { match: vi.fn(async () => undefined) });
    await expect(verifySignedPassport("FUNDI1.valid-looking-text"))
      .rejects.toMatchObject({ code: "VerifierUnavailable" });
    expect(engine.verifyPassportWithWasm).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("passes cached raw pack bytes to Rust for level-two verification without fetch", async () => {
    const cachedBytes = new Uint8Array([123, 125]);
    const cachedResponse = new Response(cachedBytes);
    const cacheMatch = vi.fn(async () => cachedResponse);
    vi.stubGlobal("caches", { match: cacheMatch });
    const result = await verifySignedPassport("FUNDI1.valid-looking-text");
    expect(result.assurance).toEqual({ kind: "IntegrityAndDecision" });
    expect(engine.verifyPassportWithWasm).toHaveBeenCalledTimes(2);
    expect(engine.verifyPassportWithWasm).toHaveBeenLastCalledWith(
      "FUNDI1.valid-looking-text", cachedBytes, "1.0.0",
    );
    expect(cacheMatch).toHaveBeenCalledWith(
      expect.objectContaining({ url: "https://fundi.test/regions/KE/1.json" }),
    );
    expect(fetch).not.toHaveBeenCalled();
  });
});
