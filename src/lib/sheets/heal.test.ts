import { describe, expect, it } from "vitest";
import {
  HISTORY_HEADERS,
  LINE_HEADERS,
  QUOTE_HEADERS,
  SUPPLIER_HEADERS,
  TAB_NAMES,
} from "@/constants/sheets";
import { planSheetHeal } from "@/lib/sheets/heal";

describe("sheet schema", () => {
  it("keeps the four procurement tabs and stable header names", () => {
    expect(TAB_NAMES).toEqual({
      quotes: "quotes_and_bills",
      lines: "line_items",
      suppliers: "suppliers",
      history: "price_history",
    });
    expect(QUOTE_HEADERS).toEqual([
      "doc_id",
      "created_by",
      "supplier_id",
      "supplier_name",
      "doc_type",
      "doc_number",
      "doc_date",
      "currency",
      "vat_mode",
      "bill_discount",
      "subtotal_pre_vat",
      "vat_amount",
      "stated_total",
      "calculated_total",
      "totals_match",
      "source",
      "content_hash",
      "note",
      "created_at",
      "updated_at",
    ]);
    expect(LINE_HEADERS).toEqual([
      "doc_id",
      "item_row_id",
      "line_no",
      "item_name",
      "supplier_id",
      "original_qty",
      "original_unit",
      "free_qty",
      "effective_qty",
      "standard_qty",
      "standard_unit",
      "line_amount",
      "discount_share",
      "amount_pre_vat",
      "effective_unit_price",
      "is_free_gift",
      "match_key",
      "created_at",
    ]);
    expect(SUPPLIER_HEADERS).toEqual([
      "supplier_id",
      "supplier_name",
      "tax_id",
      "note",
      "created_at",
    ]);
    expect(HISTORY_HEADERS).toEqual([
      "history_id",
      "doc_id",
      "item_row_id",
      "supplier_id",
      "supplier_name",
      "item_name",
      "match_key",
      "standard_unit",
      "effective_unit_price",
      "recorded_at",
    ]);
  });
});

describe("planSheetHeal", () => {
  it("adds missing tabs and missing headers without removing user columns", () => {
    const plan = planSheetHeal([
      { title: "quotes_and_bills", headers: ["doc_id", "custom_note"] },
      { title: "สรุปของฉัน", headers: ["อะไรก็ได้"] },
    ]);

    expect(plan.createTabs).toEqual(["line_items", "suppliers", "price_history"]);
    expect(plan.appendHeaders).toEqual([
      { tab: "quotes_and_bills", headers: QUOTE_HEADERS.slice(1) },
    ]);
    expect(JSON.stringify(plan)).not.toContain("delete");
    expect(Object.keys(plan).sort()).toEqual(["appendHeaders", "createTabs"]);
  });

  it("leaves a complete workbook untouched", () => {
    const plan = planSheetHeal([
      { title: "quotes_and_bills", headers: [...QUOTE_HEADERS, "custom_note"] },
      { title: "line_items", headers: [...LINE_HEADERS] },
      { title: "suppliers", headers: [...SUPPLIER_HEADERS] },
      { title: "price_history", headers: [...HISTORY_HEADERS] },
    ]);

    expect(plan.createTabs).toEqual([]);
    expect(plan.appendHeaders).toEqual([]);
  });
});
