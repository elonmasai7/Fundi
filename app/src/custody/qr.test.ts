/** Check the QR encoder accepts the protocol's maximum text size and rejects oversized values. */

import { describe, expect, it } from "vitest";

import { createPassportQr } from "./qr";

describe("signed passport QR encoding", () => {
  it("encodes a maximum-length text form with error correction M", async () => {
    const text = `FUNDI1.${"A".repeat(683)}`;
    const dataUrl = await createPassportQr(text);
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("rejects text forms above the protocol limit", async () => {
    await expect(createPassportQr(`FUNDI1.${"A".repeat(684)}`)).rejects.toThrow(RangeError);
  });
});
