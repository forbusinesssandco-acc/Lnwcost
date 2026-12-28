import { beforeEach, expect, it, vi } from "vitest";
import { PO_RECEIPT_HEADERS } from "@/constants/sheets";
import { addPoReceipt, readPoReceiptLines } from "./goods-watch";

const rows: string[][] = [];
vi.mock("@/lib/issued-doc", () => ({
  readIssuedSalesDocumentDetail: async () => ({ lines: [{ item_row_id: "line-1", item_name: "อะไหล่", original_qty: "10", original_unit: "ชิ้น" }] }),
}));
vi.mock("@/lib/sheets/google", () => ({
  ensureWorkbookTabs: async () => undefined,
  readTabValues: async () => rows.map((row) => [...row]),
  appendTabValues: async (_token: string, _sheet: string, _tab: string, values: string[][]) => { rows.push(...values); },
}));

beforeEach(() => { rows.splice(0, rows.length, [...PO_RECEIPT_HEADERS]); });

it("accepts at most the ordered PO quantity when two receipts race", async () => {
  const input = { poRecordId: "po-1", itemRowId: "line-1", quantity: 6, unit: "ชิ้น", receivedDate: "2026-12-28", type: "goods" as const, actorSub: "actor" };
  const results = await Promise.all([
    addPoReceipt("token", "sheet", "user", { ...input, receiptId: "event-a" }),
    addPoReceipt("token", "sheet", "user", { ...input, receiptId: "event-b" }),
  ]);
  expect(results.sort()).toEqual(["ok", "over-received"]);
  const lines = await readPoReceiptLines("token", "sheet", "po-1");
  expect(lines?.[0].totalRecordedQuantity).toBe(6);
  expect(lines?.[0].history).toHaveLength(1);
});

it("returns the original result when a receipt is retried", async () => {
  const input = { poRecordId: "po-1", itemRowId: "line-1", quantity: 3, unit: "ชิ้น", receivedDate: "2026-12-28", type: "goods" as const, actorSub: "actor", receiptId: "event-a" };
  expect(await addPoReceipt("token", "sheet", "user", input)).toBe("ok");
  expect(await addPoReceipt("token", "sheet", "user", input)).toBe("ok");
  expect(rows).toHaveLength(2);
});
