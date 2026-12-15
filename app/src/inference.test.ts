/** Unit tests for non-maximum suppression used after YOLO model inference. */

import { describe, expect, it } from "vitest";

import { nonMaximumSuppression } from "./inference";
import type { Detection } from "./types";

const detection = (classId: number, confidence: number, x1: number, y1: number, x2: number, y2: number): Detection =>
  ({ classId, confidence, x1, y1, x2, y2 });

describe("nonMaximumSuppression", () => {
  it("keeps the strongest overlapping detection of the same class", () => {
    const result = nonMaximumSuppression([
      detection(0, 0.91, 0, 0, 100, 100),
      detection(0, 0.80, 2, 2, 98, 98),
      detection(1, 0.75, 2, 2, 98, 98),
    ], 0.45);
    expect(result).toHaveLength(2);
    expect(result[0]?.confidence).toBe(0.91);
    expect(result[1]?.classId).toBe(1);
  });

  it("keeps boxes with low overlap", () => {
    const result = nonMaximumSuppression([
      detection(0, 0.91, 0, 0, 20, 20),
      detection(0, 0.80, 40, 40, 60, 60),
    ], 0.45);
    expect(result).toHaveLength(2);
  });
});
