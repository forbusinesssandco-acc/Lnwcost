import { expect, it, vi } from "vitest";
import { GOODS_WATCH_HEADERS } from "@/constants/sheets";
import { cellsFor } from "@/lib/sheets/rows";
import { purgeGoodsWatchPoRecords } from "./goods-watch";

const rows = [
  [...GOODS_WATCH_HEADERS],
  cellsFor(GOODS_WATCH_HEADERS, {
    watch_id: "w1",
    title: "PO-OLD",
    supplier_name: "A",
    po_record_id: "po-deleted",
    follow_up_date: "2026-12-01",
    source: "po",
    status_id: "todo",
    doc_kind: "po",
    doc_id: "po-deleted",
    doc_number: "PO-OLD",
  }),
  cellsFor(GOODS_WATCH_HEADERS, {
    watch_id: "w2",
    title: "PO-KEEP",
    supplier_name: "B",
    po_record_id: "po-kept",
    follow_up_date: "2026-12-02",
    source: "po",
    status_id: "todo",
    doc_kind: "po",
    doc_id: "po-kept",
    doc_number: "PO-KEEP",
  }),
];

vi.mock("@/lib/sheets/google", () => ({
  ensureWorkbookTabs: vi.fn(),
  readTabValues: async () => rows.map((row) => [...row]),
  appendTabValues: vi.fn(),
}));
vi.mock("@/lib/sheets/google-sheets-client", () => ({
  columnLetter: (index: number) => String.fromCharCode(65 + Math.min(index, 25)),
  quotedSheet: () => "goods_watch",
  writeRanges: async (_t: string, _s: string, ranges: { values: string[][] }[]) => {
    rows.length = 0;
    rows.push(...ranges[0].values);
  },
}));

it("unlinks goods_watch rows tied to deleted purchase orders", async () => {
  await purgeGoodsWatchPoRecords("token", "sheet", ["po-deleted"]);
  expect(rows[1]?.[GOODS_WATCH_HEADERS.indexOf("doc_missing")]).toBe("true");
  expect(rows[2]?.[GOODS_WATCH_HEADERS.indexOf("doc_id")]).toBe("po-kept");
  expect(rows[2]?.[GOODS_WATCH_HEADERS.indexOf("doc_missing")]).toBe("");
});
