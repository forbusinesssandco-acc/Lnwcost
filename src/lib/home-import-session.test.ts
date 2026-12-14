import { describe, expect, it } from "vitest";
import {
  createImportStack,
  pruneImportStacks,
  reconcileImportStacks,
} from "@/lib/home-import-session";

describe("pruneImportStacks", () => {
  it("drops queue ids that no longer exist in IndexedDB", () => {
    const stacks = [createImportStack(["a", "b", "c"])];
    expect(pruneImportStacks(stacks, ["a", "c"])).toEqual([{ ...stacks[0]!, queueIds: ["a", "c"] }]);
  });

  it("removes empty stacks after prune", () => {
    expect(pruneImportStacks([createImportStack(["gone"])], [])).toEqual([]);
  });
});

describe("reconcileImportStacks", () => {
  it("recovers one stack when session has no groups", () => {
    const next = reconcileImportStacks([], ["c", "d"], []);
    expect(next).toHaveLength(1);
    expect(next[0]?.queueIds).toEqual(["c", "d"]);
  });

  it("does not add orphans when saved groups already exist", () => {
    const stacks = [createImportStack(["a", "b"])];
    expect(reconcileImportStacks(stacks, ["c", "d"], [])).toEqual(stacks);
  });

  it("skips orphans the user hid from the home stack", () => {
    expect(reconcileImportStacks([], ["c"], ["c"])).toEqual([]);
  });
});