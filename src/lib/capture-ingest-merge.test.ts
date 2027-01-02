import { describe, expect, it } from "vitest";

import { mergeQueueIdsAfterIngest, shouldTryServerPaddleOcr } from "@/lib/capture-ingest";

describe("mergeQueueIdsAfterIngest", () => {
  it("drops removed ids then appends new ones without duplicates", () => {
    expect(mergeQueueIdsAfterIngest(["a", "b", "c"], ["c", "d"], ["b"])).toEqual(["a", "c", "d"]);
  });
});

describe("shouldTryServerPaddleOcr", () => {
  it("runs local server PaddleOCR for signed-in online image uploads without requiring external AI consent", () => {
    expect(shouldTryServerPaddleOcr(true, true, true)).toBe(true);
    expect(shouldTryServerPaddleOcr(true, false, true)).toBe(false);
    expect(shouldTryServerPaddleOcr(true, true, false)).toBe(false);
    expect(shouldTryServerPaddleOcr(false, true, true)).toBe(false);
  });
});