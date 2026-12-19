import { describe, expect, it } from "vitest";
import { DATABASE_SHEET_TITLE } from "@/lib/sheet-title";
import {
  filterLinkedSheetsOnDrive,
  importSheetDisplayTitle,
  resolveDefaultImportSheetId,
  uniqueLinkedSheetsById,
} from "@/lib/import-save-target";

describe("import-save-target", () => {
  it("prefers active spreadsheet when schema-compatible", () => {
    const compatible = [
      { id: "a", title: "ฐานข้อมูลรวม" },
      { id: "b", title: "ฐานข้อมูล 2" },
    ];
    expect(resolveDefaultImportSheetId(compatible, "b")).toBe("b");
  });

  it("prefers ฐานข้อมูลรวม when active is not in list", () => {
    const compatible = [
      { id: "x", title: "ฐานข้อมูล 2" },
      { id: "a", title: DATABASE_SHEET_TITLE },
    ];
    expect(resolveDefaultImportSheetId(compatible, "missing")).toBe("a");
  });

  it("display title falls back to database sheet label", () => {
    expect(importSheetDisplayTitle({ id: "only-id", title: "only-id" })).toBe(DATABASE_SHEET_TITLE);
    expect(importSheetDisplayTitle({ id: "a", title: "ชีตทดสอบ" })).toBe("ชีตทดสอบ");
  });

  it("dedupes linked sheets by spreadsheet id", () => {
    expect(
      uniqueLinkedSheetsById([
        { id: "a", title: DATABASE_SHEET_TITLE },
        { id: "a", title: "ซ้ำ" },
        { id: "b", title: DATABASE_SHEET_TITLE },
      ]),
    ).toEqual([
      { id: "a", title: DATABASE_SHEET_TITLE },
      { id: "b", title: DATABASE_SHEET_TITLE },
    ]);
  });

  it("filters compatible picks to spreadsheets still on Drive", () => {
    const sheets = [
      { id: "live", title: DATABASE_SHEET_TITLE },
      { id: "stale", title: DATABASE_SHEET_TITLE },
    ];
    expect(filterLinkedSheetsOnDrive(sheets, [{ id: "live" }], ["gone"])).toEqual([
      { id: "live", title: DATABASE_SHEET_TITLE },
    ]);
  });
});