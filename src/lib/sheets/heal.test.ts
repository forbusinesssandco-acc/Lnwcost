import { describe, expect, it } from "vitest";
import {
  BANK_HEADERS,
  HISTORY_HEADERS,
  LINE_HEADERS,
  QUOTE_HEADERS,
  SUPPLIER_HEADERS,
  TAB_NAMES,
} from "@/constants/sheets";
import { planSheetHeal } from "@/lib/sheets/heal";

describe("sheet schema", () => {
  it("keeps procurement tabs and stable header names", () => {
    expect(TAB_NAMES).toEqual({
      quotes: "quotes_and_bills",
      lines: "line_items",
      suppliers: "suppliers",
      history: "price_history",
      banks: "bank_accounts",
    });
    expect(QUOTE_HEADERS.slice(0, 20)).toEqual([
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
    expect(QUOTE_HEADERS).toContain("seller_tax_id");
    expect(QUOTE_HEADERS).toContain("received_at");
    expect(LINE_HEADERS).toContain("sku");
    expect(LINE_HEADERS).toContain("printed_unit_price");
    expect(SUPPLIER_HEADERS).toContain("address");
    expect(HISTORY_HEADERS).toContain("sku");
    expect(BANK_HEADERS).toContain("account_number");
  });
});

describe("planSheetHeal", () => {
  it("adds missing tabs and missing headers without removing user columns", () => {
    const plan = planSheetHeal([
      { title: "quotes_and_bills", headers: ["doc_id", "custom_note"] },
      { title: "สรุปของฉัน", headers: ["อะไรก็ได้"] },
    ]);

    expect(plan.createTabs).toEqual(["line_items", "suppliers", "price_history", "bank_accounts"]);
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
      { title: "bank_accounts", headers: [...BANK_HEADERS] },
    ]);

    expect(plan.createTabs).toEqual([]);
    expect(plan.appendHeaders).toEqual([]);
  });
});
