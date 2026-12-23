import { describe, expect, it } from "vitest";

import { mergeQueueIdsAfterIngest } from "@/lib/capture-ingest";

describe("mergeQueueIdsAfterIngest", () => {
  it("drops removed ids then appends new ones without duplicates", () => {
    expect(mergeQueueIdsAfterIngest(["a", "b", "c"], ["c", "d"], ["b"])).toEqual(["a", "c", "d"]);
  });
});