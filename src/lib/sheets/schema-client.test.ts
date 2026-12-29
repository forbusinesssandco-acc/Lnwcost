import { beforeEach, describe, expect, it, vi } from "vitest";

import { linkedSheetCanBeMain, orderIdsFirst, splitLinkedSheetSchema } from "@/lib/sheets/schema-client";

const storage = new Map<string, string>();

beforeEach(() => {
  storage.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  });
});

describe("orderIdsFirst", () => {
  it("pulls preferred spreadsheet ids to the front", () => {
    expect(orderIdsFirst(["c", "a", "b"], ["b", "a"])).toEqual(["a", "b", "c"]);
  });
});

describe("linkedSheetCanBeMain", () => {
  it("honors in-flight matches from settings state", () => {
    expect(linkedSheetCanBeMain("acc", "sheet-a", ["sheet-a"])).toBe(true);
    expect(linkedSheetCanBeMain("acc", "sheet-b", ["sheet-a"])).toBe(false);
  });

  it("does not treat an empty state list as final when cache is still empty", () => {
    expect(linkedSheetCanBeMain("acc", "sheet-one", [])).toBe(false);
  });
});

describe("splitLinkedSheetSchema", () => {
  it("marks unknown ids as pending when no cache is available", () => {
    expect(splitLinkedSheetSchema("acc", ["sheet-one", "sheet-two"])).toEqual({
      matches: [],
      pending: ["sheet-one", "sheet-two"],
    });
  });

  it("re-probes fresh negative cache when reprobeMisses is set", () => {
    const key = "lnwcost:sheet-schema:acc";
    const at = Date.now();
    storage.set(key, JSON.stringify({ "sheet-old": { ok: false, at } }));
    expect(splitLinkedSheetSchema("acc", ["sheet-old", "sheet-new"])).toEqual({
      matches: [],
      pending: ["sheet-new"],
    });
    expect(splitLinkedSheetSchema("acc", ["sheet-old", "sheet-new"], at, { reprobeMisses: true })).toEqual({
      matches: [],
      pending: ["sheet-old", "sheet-new"],
    });
  });
});
