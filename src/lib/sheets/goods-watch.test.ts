import { expect, it, vi } from "vitest";
import { GOODS_WATCH_HEADERS } from "@/constants/sheets";
import { listGoodsWatch, removeGoodsWatch, updateGoodsWatchDate } from "./goods-watch";

const rows = [[...GOODS_WATCH_HEADERS] as string[]];
vi.mock("@/lib/sheets/google", () => ({
  ensureWorkbookTabs: vi.fn(),
  readTabValues: async () => rows,
  appendTabValues: async (_t: string, _s: string, _tab: string, values: string[][]) => rows.push(...values),
}));
vi.mock("@/lib/sheets/google-sheets-client", () => ({
  columnLetter: () => "H",
  quotedSheet: () => "goods_watch",
  writeRanges: async (_t: string, _s: string, ranges: { values: string[][] }[]) => {
    rows[1] = ranges[0].values[0];
  },
}));
vi.mock("@/lib/issued-doc", () => ({
  readIssuedSalesDocumentsCatalog: async (_token: string, _sheet: string, kinds: string[]) => {
    expect(kinds).toEqual(["po"]);
    const po = { doc_kind: "po", doc_id: "a", doc_number: "PO1", due_date: "21/12/2569", doc_date: "2026-12-01" };
    return [po, po, { ...po, doc_id: "b", due_date: "invalid" }, { ...po, doc_id: "c", doc_kind: "pqt" }];
  },
}));

it("projects each PO once, then retains date changes and closure", async () => {
  const list = () => listGoodsWatch("token", "sheet");
  const items = await list();
  expect(items.map((item) => item.followUpDate)).toEqual(["2026-12-21", "2026-12-01"]);
  expect(rows).toHaveLength(1);
  const id = items[0].id;
  await updateGoodsWatchDate("token", "sheet", id, "2027-01-01", "user");
  expect((await list()).map((item) => item.followUpDate)).toEqual(["2027-01-01", "2026-12-01"]);
  await removeGoodsWatch("token", "sheet", id, "user");
  expect((await list()).map((item) => item.poRecordId)).toEqual(["b"]);
});
