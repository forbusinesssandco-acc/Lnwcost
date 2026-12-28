import { expect, it, vi } from "vitest";
import { GOODS_WATCH_HEADERS } from "@/constants/sheets";
import { purgeGoodsWatchPoRecords } from "./goods-watch";

const rows = [
  [...GOODS_WATCH_HEADERS],
  [
    "w1",
    "PO-OLD",
    "A",
    "po-deleted",
    "2026-12-01",
    "",
    "po",
    "u",
    new Date().toISOString(),
  ],
  [
    "w2",
    "PO-KEEP",
    "B",
    "po-kept",
    "2026-12-02",
    "",
    "po",
    "u",
    new Date().toISOString(),
  ],
  ["w3", "PO-OLD", "A", "po-deleted", "2026-12-03", "", "po", "u", new Date().toISOString()],
] as string[][];

vi.mock("@/lib/sheets/google", () => ({
  ensureWorkbookTabs: vi.fn(),
  readTabValues: async () => rows,
  appendTabValues: vi.fn(),
}));
vi.mock("@/lib/sheets/google-sheets-client", () => ({
  columnLetter: () => "H",
  quotedSheet: () => "goods_watch",
  writeRanges: async (_t: string, _s: string, ranges: { values: string[][] }[]) => {
    rows.length = 0;
    rows.push(...ranges[0].values);
  },
}));

it("drops goods_watch rows tied to deleted purchase orders", async () => {
  await purgeGoodsWatchPoRecords("token", "sheet", ["po-deleted"]);
  expect(rows).toHaveLength(4);
  expect(rows[1]?.[3]).toBe("po-kept");
  expect(rows[2]?.every((value) => value === "")).toBe(true);
  expect(rows[3]?.every((value) => value === "")).toBe(true);
});
