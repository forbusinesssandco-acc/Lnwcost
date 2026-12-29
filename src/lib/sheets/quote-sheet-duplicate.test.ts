import { describe, expect, it } from "vitest";
import { BANK_HEADERS, LINE_HEADERS, QUOTE_HEADERS, TAB_NAMES } from "@/constants/sheets";
import { quoteIsAlreadyOnSheet } from "@/lib/sheets/quote-sheet-duplicate";
import type { TabGrid } from "@/lib/sheets/mutate";
import type { SyncRecords } from "@/lib/sheets/rows";

const docId = "doc-reimport-1";

const record: SyncRecords = {
  quote: {
    doc_id: docId,
    created_by: "user-a",
    supplier_id: "sup-1",
    supplier_name: "ร้านทดสอบ",
    doc_number: "INV-01",
    doc_date: "1/1/2568",
    stated_total: "100",
    created_at: "t1",
  },
  supplier: { supplier_id: "sup-1", supplier_name: "ร้านทดสอบ", created_at: "t1" },
  lines: [
    {
      doc_id: docId,
      item_row_id: "line-1",
      item_name: "ท่อ PVC",
      line_amount: "100",
      original_qty: "1",
      original_unit: "ท่อน",
      line_no: "1",
      is_free_gift: "FALSE",
      created_at: "t1",
    },
  ],
  history: [],
  payments: [],
};

function grid(headers: readonly string[], rows: string[][]): TabGrid {
  return { headers: [...headers], rows };
}

describe("quoteIsAlreadyOnSheet", () => {
  it("treats re-import with the same doc_id as duplicate", () => {
    const grids = {
      [TAB_NAMES.quotes]: grid(QUOTE_HEADERS, [
        Object.fromEntries(
          QUOTE_HEADERS.map((header) => {
            if (header === "doc_id") return [header, docId];
            if (header === "supplier_name") return [header, "ร้านทดสอบ"];
            if (header === "doc_number") return [header, "INV-01"];
            if (header === "doc_date") return [header, "1/1/2568"];
            if (header === "stated_total") return [header, "100"];
            return [header, ""];
          }),
        ),
      ].map((row) => QUOTE_HEADERS.map((header) => row[header] ?? ""))),
      [TAB_NAMES.lines]: grid(LINE_HEADERS, [
        LINE_HEADERS.map((header) => {
          if (header === "doc_id") return docId;
          if (header === "item_row_id") return "line-1";
          if (header === "item_name") return "ท่อ PVC";
          if (header === "line_amount") return "100";
          if (header === "original_qty") return "1";
          if (header === "original_unit") return "ท่อน";
          if (header === "line_no") return "1";
          if (header === "is_free_gift") return "FALSE";
          return "";
        }),
      ]),
      [TAB_NAMES.banks]: grid(BANK_HEADERS, []),
    };
    expect(quoteIsAlreadyOnSheet(grids, record)).toBe(true);
  });
});