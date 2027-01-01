import { describe, expect, it } from "vitest";
import {
  BANK_HEADERS,
  HISTORY_HEADERS,
  LINE_HEADERS,
  PURCHASE_HEADERS,
  PURCHASE_LINE_HEADERS,
  QUOTE_HEADERS,
  REQUIRED_TABS,
  SUPPLIER_HEADERS,
  TAB_NAMES,
} from "@/constants/sheets";
import { conflictSheetTitles, gridsCanBeMainDatabase, gridsMatchAppSchema, planSheetHeal, workbookCellsAreEmpty } from "@/lib/sheets/heal";
import { headerRowsForSchema } from "@/lib/sheets/sheet-header-rows";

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
      goodsWatch: "goods_watch",
      poReceipts: "po_receipts",
      workChecklist: "work_checklist",
      workEvents: "work_events",
      workStatuses: "work_statuses",
      contacts: "contacts",
    });
    expect(QUOTE_HEADERS.slice(0, 12)).toEqual([
      "doc_id",
      "doc_type",
      "doc_number",
      "doc_date",
      "currency",
      "reference_no",
      "validity_text",
      "due_date",
      "supplier_id",
      "supplier_name",
      "seller_branch",
      "seller_branch_code",
    ]);
    expect(QUOTE_HEADERS).toContain("seller_tax_id");
    expect(QUOTE_HEADERS).toContain("received_at");
    expect(LINE_HEADERS).toContain("sku");
    expect(LINE_HEADERS).toContain("printed_unit_price");
    expect(SUPPLIER_HEADERS).toContain("address_line1");
    expect(SUPPLIER_HEADERS).not.toContain("address");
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

describe("workbookCellsAreEmpty", () => {
  it("treats a blank default sheet as empty and any text as data", () => {
    expect(workbookCellsAreEmpty([[], [[""]]])).toBe(true);
    expect(workbookCellsAreEmpty([[["ทดสอบ"]]])).toBe(false);
  });
});

describe("gridsMatchAppSchema", () => {
  it("accepts the first header row from createSpreadsheet", () => {
    const created = REQUIRED_TABS.map((tab) => ({
      title: tab.title,
      headers: headerRowsForSchema(tab.headers)[0] ?? [],
    }));
    expect(gridsMatchAppSchema(created)).toBe(true);
  });

  it("accepts a workbook only when every app header is already present", () => {
    const full = REQUIRED_TABS.map((tab) => ({ title: tab.title, headers: [...tab.headers] }));
    expect(gridsMatchAppSchema(full)).toBe(true);
    expect(gridsMatchAppSchema(full.slice(0, 2))).toBe(false);
    expect(gridsMatchAppSchema([{ title: TAB_NAMES.quotes, headers: ["doc_id"] }])).toBe(false);
  });
});

describe("gridsCanBeMainDatabase", () => {
  it("accepts a database workbook that is missing a newer required tab", () => {
    const withoutReceipts = REQUIRED_TABS.filter((tab) => tab.title !== TAB_NAMES.poReceipts).map((tab) => ({
      title: tab.title,
      headers: [...tab.headers],
    }));
    expect(gridsMatchAppSchema(withoutReceipts)).toBe(false);
    expect(gridsCanBeMainDatabase(withoutReceipts)).toBe(true);
  });

  it("rejects issued-kind or incomplete workbooks", () => {
    expect(gridsCanBeMainDatabase([{ title: "po_documents", headers: ["doc_id"] }])).toBe(false);
  });
});

describe("planSheetHeal", () => {
  it("adds missing tabs and missing headers without removing user columns", () => {
    const plan = planSheetHeal([
      { title: "quotes_and_bills", headers: ["doc_id", "custom_note"] },
      { title: "สรุปของฉัน", headers: ["อะไรก็ได้"] },
    ]);

    expect(plan.createTabs).toEqual(
      REQUIRED_TABS.filter((tab) => tab.title !== "quotes_and_bills").map((tab) => tab.title),
    );
    expect(plan.appendHeaders).toEqual([
      { tab: "quotes_and_bills", headers: QUOTE_HEADERS.slice(1) },
    ]);
    expect(JSON.stringify(plan)).not.toContain("delete");
    expect(Object.keys(plan).sort()).toEqual(["appendHeaders", "createTabs"]);
  });

  it("leaves a complete workbook untouched", () => {
    const plan = planSheetHeal(REQUIRED_TABS.map((tab) => ({ title: tab.title, headers: [...tab.headers, "custom_note"] })));

    expect(plan.createTabs).toEqual([]);
    expect(plan.appendHeaders).toEqual([]);
  });
});
