import { describe, expect, it } from "vitest";
import {
  BANK_HEADERS,
  COMPANY_HEADERS,
  CUSTOMER_HEADERS,
  HISTORY_HEADERS,
  LINE_HEADERS,
  PURCHASE_HEADERS,
  PURCHASE_LINE_HEADERS,
  QUOTE_HEADERS,
  SALES_DOC_HEADERS,
  SALES_DOC_LINE_HEADERS,
  SUPPLIER_HEADERS,
  TAB_NAMES,
} from "@/constants/sheets";
import { conflictSheetTitles, planSheetHeal } from "@/lib/sheets/heal";

describe("sheet schema", () => {
  it("keeps procurement tabs and stable header names", () => {
    expect(TAB_NAMES).toEqual({
      quotes: "quotes_and_bills",
      lines: "line_items",
      suppliers: "suppliers",
      customers: "customers",
      companies: "companies",
      salesDocs: "sales_documents",
      salesDocLines: "sales_document_lines",
      history: "price_history",
      banks: "bank_accounts",
      purchases: "purchases",
      purchaseLines: "purchase_lines",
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
    expect(PURCHASE_HEADERS).toContain("source_doc_id");
    expect(PURCHASE_HEADERS).toContain("scope");
    expect(PURCHASE_LINE_HEADERS).toContain("source_item_row_id");
  });
});

describe("conflictSheetTitles", () => {
  it("selects only Google conflict copies", () => {
    expect(
      conflictSheetTitles([
        "purchases",
        "purchase_lines",
        "purchases_conflict1982842899",
        "purchase_lines_conflict138575948",
        "quotes_and_bills",
      ]),
    ).toEqual(["purchases_conflict1982842899", "purchase_lines_conflict138575948"]);
  });
});

describe("planSheetHeal", () => {
  it("adds missing tabs and missing headers without removing user columns", () => {
    const plan = planSheetHeal([
      { title: "quotes_and_bills", headers: ["doc_id", "custom_note"] },
      { title: "สรุปของฉัน", headers: ["อะไรก็ได้"] },
    ]);

    expect(plan.createTabs).toEqual([
      "line_items",
      "suppliers",
      "customers",
      "companies",
      "sales_documents",
      "sales_document_lines",
      "price_history",
      "bank_accounts",
      "purchases",
      "purchase_lines",
    ]);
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
      { title: "customers", headers: [...CUSTOMER_HEADERS] },
      { title: "companies", headers: [...COMPANY_HEADERS] },
      { title: "sales_documents", headers: [...SALES_DOC_HEADERS] },
      { title: "sales_document_lines", headers: [...SALES_DOC_LINE_HEADERS] },
      { title: "price_history", headers: [...HISTORY_HEADERS] },
      { title: "bank_accounts", headers: [...BANK_HEADERS] },
      { title: "purchases", headers: [...PURCHASE_HEADERS] },
      { title: "purchase_lines", headers: [...PURCHASE_LINE_HEADERS] },
    ]);

    expect(plan.createTabs).toEqual([]);
    expect(plan.appendHeaders).toEqual([]);
  });
});
