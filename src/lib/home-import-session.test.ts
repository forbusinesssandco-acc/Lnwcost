import { describe, expect, it } from "vitest";
import { readLine } from "@/lib/draft";
import { emptyDraft } from "@/lib/draft";
import {
  createImportStack,
  dedupeImportStacks,
  healImportStackQueueIds,
  homePendingQueueCountFromSession,
  pruneImportStacks,
  reconcileImportStacks,
  unassignedImportQueueIds,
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

describe("unassignedImportQueueIds", () => {
  it("drops ids already held by a stack", () => {
    const stacks = [createImportStack(["a", "b"])];
    expect(unassignedImportQueueIds(stacks, ["b", "c"])).toEqual(["c"]);
  });
});

describe("dedupeImportStacks", () => {
  it("keeps the first stack when two stacks share the same queue ids", () => {
    const first = createImportStack(["a"]);
    const second = createImportStack(["a"]);
    expect(dedupeImportStacks([first, second])).toEqual([first]);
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

describe("healImportStackQueueIds", () => {
  it("swaps a broken card for the issuable copy with the same file name", () => {
    const broken = emptyDraft("h1", "image");
    broken.supplierName = "ศุฐิศา";
    broken.statedTotal = "4615.31";
    const fixed = emptyDraft("h2", "image");
    fixed.lines = [readLine({ name: "PVC", quantity: "1", unit: "ม้วน", amount: "4615.31" }, "row-1")];
    const items = [
      { id: "broken-id", fileName: "quote.jpg", draft: broken },
      { id: "good-id", fileName: "quote.jpg", draft: fixed },
    ];
    const stacks = [createImportStack(["broken-id"])];
    expect(healImportStackQueueIds(stacks, items)).toEqual([{ ...stacks[0]!, queueIds: ["good-id"] }]);
  });
});

describe("homePendingQueueCountFromSession", () => {
  it("returns zero when every queue id is hidden from home", () => {
    expect(
      homePendingQueueCountFromSession({ stacks: [], hiddenQueueIds: ["a", "b", "c"] }, [
        "a",
        "b",
        "c",
      ]),
    ).toBe(0);
  });

  it("counts ids in saved stacks but not hidden orphans", () => {
    expect(
      homePendingQueueCountFromSession(
        { stacks: [createImportStack(["a", "b"])], hiddenQueueIds: ["c"] },
        ["a", "b", "c"],
      ),
    ).toBe(2);
  });
});