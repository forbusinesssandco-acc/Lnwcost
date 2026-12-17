import { describe, expect, it } from "vitest";
import { headerLabelTh, headersMissingThaiLabel, requiredTabsInDisplayOrder } from "@/constants/sheet-labels";
import { REQUIRED_TABS, TAB_NAMES } from "@/constants/sheets";
import { headerRowsForSchema, isThaiLabelRow, sheetDataRowOffset } from "@/lib/sheets/sheet-header-rows";

describe("sheet-labels", () => {
  it("covers every schema header with Thai text", () => {
    expect(headersMissingThaiLabel()).toEqual([]);
  });

  it("lists tabs in workbook order", () => {
    const titles = requiredTabsInDisplayOrder().map((tab) => tab.title);
    expect(titles[0]).toBe(TAB_NAMES.companies);
    expect(titles).toContain(TAB_NAMES.quotes);
    expect(titles.length).toBe(REQUIRED_TABS.length);
  });
});

describe("sheet-header-rows", () => {
  it("detects Thai description row under snake_case headers", () => {
    const headers = ["doc_id", "supplier_name"];
    const labelRow = headers.map((key) => headerLabelTh(key));
    expect(isThaiLabelRow(headers, labelRow)).toBe(true);
    expect(sheetDataRowOffset([headers, labelRow])).toBe(2);
  });

  it("writes only English header row for new sheets", () => {
    expect(headerRowsForSchema(["doc_id", "supplier_name"])).toEqual([["doc_id", "supplier_name"]]);
    expect(sheetDataRowOffset(headerRowsForSchema(["doc_id"]))).toBe(1);
  });

  it("keeps legacy single-header sheets readable", () => {
    const dataRow = ["doc_01", "vendor_alpha"];
    expect(sheetDataRowOffset([["doc_id", "supplier_name"], dataRow])).toBe(1);
  });
});