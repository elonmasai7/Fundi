/** Unit tests for model-score conversion and browser translation coverage. */

import { describe, expect, it } from "vitest";

import { probabilityToBasisPoints } from "./preprocess";
import { CUSTODY_TRANSLATION_KEYS, ENGINE_TRANSLATION_KEYS, translate } from "./i18n";


describe("probability conversion", () => {
  it("converts probabilities to basis points once using half-up rounding", () => {
    expect(probabilityToBasisPoints(0)).toBe(0);
    expect(probabilityToBasisPoints(0.65505)).toBe(6551);
    expect(probabilityToBasisPoints(1)).toBe(10_000);
  });

  it("rejects NaN and out-of-range probabilities", () => {
    expect(() => probabilityToBasisPoints(Number.NaN)).toThrow(RangeError);
    expect(() => probabilityToBasisPoints(1.01)).toThrow(RangeError);
    expect(() => probabilityToBasisPoints(-0.1)).toThrow(RangeError);
  });
});

describe("engine translation coverage", () => {
  it("contains a non-placeholder English and Swahili string for every engine code", () => {
    for (const key of ENGINE_TRANSLATION_KEYS) {
      expect(translate("en", key)).not.toBe(key);
      expect(translate("sw", key)).not.toBe(key);
    }
  });
});


describe("custody translation coverage", () => {
  it("contains a non-placeholder English and Swahili string for every verifier label and error", () => {
    for (const key of CUSTODY_TRANSLATION_KEYS) {
      expect(translate("en", key)).not.toBe(key);
      expect(translate("sw", key)).not.toBe(key);
    }
  });
});
