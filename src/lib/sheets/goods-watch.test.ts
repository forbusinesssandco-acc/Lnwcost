import { expect, it, vi } from "vitest";
import {
  GOODS_WATCH_HEADERS,
  PO_RECEIPT_HEADERS,
  WORK_CHECKLIST_HEADERS,
  WORK_EVENT_HEADERS,
  WORK_STATUS_HEADERS,
} from "@/constants/sheets";
import { listGoodsWatch, removeGoodsWatch, updateGoodsWatchDate, updateWorkItem } from "./goods-watch";

const tabs: Record<string, string[][]> = {
  goods_watch: [[...GOODS_WATCH_HEADERS]],
  po_receipts: [[...PO_RECEIPT_HEADERS]],
  work_checklist: [[...WORK_CHECKLIST_HEADERS]],
  work_events: [[...WORK_EVENT_HEADERS]],
  work_statuses: [[...WORK_STATUS_HEADERS]],
  quotes_and_bills: [["doc_id"]],
};

vi.mock("@/lib/db/client", () => ({ isDbConfigured: () => false }));
vi.mock("@/lib/sheets/google", () => ({
  ensureWorkbookTabs: vi.fn(),
  readTabValues: async (_t: string, _s: string, tab: string) => (tabs[tab] ?? [[]]).map((row) => [...row]),
  appendTabValues: async (_t: string, _s: string, tab: string, values: string[][]) => {
    tabs[tab] = [...(tabs[tab] ?? []), ...values];
  },
}));
vi.mock("@/lib/sheets/google-sheets-client", () => ({
  columnLetter: (index: number) => String.fromCharCode(65 + index),
  quotedSheet: (tab: string) => tab,
  batchRead: async (_t: string, _s: string, titles: string[]) => {
    const found = new Map<string, string[][]>();
    for (const title of titles) found.set(title, (tabs[title] ?? []).map((row) => [...row]));
    return found;
  },
  writeRanges: async (_t: string, _s: string, ranges: { range: string; values: string[][] }[]) => {
    const tab = ranges[0].range.split("!")[0];
    const cell = ranges[0].range.split("!")[1] ?? "";
    const current = tabs[tab] ?? [];
    if (ranges[0].values.length > 1) {
      tabs[tab] = ranges[0].values;
      return;
    }
    if (cell === "A1" || current.length <= 1) {
      tabs[tab] = [ranges[0].values[0], ...current.slice(1)];
      return;
    }
    const rowIndex = Number((cell.match(/A(\d+)/) ?? [])[1] ?? "1") - 1;
    const next = current.map((row) => [...row]);
    next[rowIndex] = ranges[0].values[0];
    tabs[tab] = next;
  },
}));
vi.mock("@/lib/issued-doc", () => ({
  readIssuedSalesDocumentsCatalog: async () => {
    const po = { doc_kind: "po", doc_id: "a", doc_number: "PO1", due_date: "21/12/2569", doc_date: "2026-12-01" };
    return [po, po, { ...po, doc_id: "b", due_date: "invalid" }, { ...po, doc_id: "c", doc_kind: "pqt" }];
  },
  readIssuedSalesDocumentDetail: async () => null,
}));

it("projects each PO once, then retains date changes and closure", async () => {
  const list = () => listGoodsWatch("token", "sheet");
  const items = await list();
  expect(items.map((item) => item.followUpDate)).toEqual(["2026-12-21", "2026-12-01"]);
  expect(tabs.goods_watch.length).toBeGreaterThan(1);
  const id = items[0].id;
  expect(await updateWorkItem("token", "sheet", id, { statusId: "doing" })).toBe(true);
  expect((await list()).find((item) => item.id === id)?.statusId).toBe("doing");
  await updateGoodsWatchDate("token", "sheet", id, "2027-01-01", "user");
  expect((await list()).map((item) => item.followUpDate)).toEqual(["2027-01-01", "2026-12-01"]);
  await removeGoodsWatch("token", "sheet", id, "user");
  expect((await list()).map((item) => item.poRecordId)).toEqual(["b"]);
});
