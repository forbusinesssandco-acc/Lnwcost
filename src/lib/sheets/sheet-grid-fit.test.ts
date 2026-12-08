import { describe, expect, it } from "vitest";
import {
  columnIndexFromLetters,
  gridNeedsForWrites,
  gridResizeRequests,
  sheetTitleFromRange,
  writeExtentFromRange,
} from "@/lib/sheets/sheet-grid-fit";

describe("sheet-grid-fit", () => {
  it("parses quoted sheet titles", () => {
    expect(sheetTitleFromRange("'po_documents'!AD1")).toBe("po_documents");
    expect(sheetTitleFromRange("'ร้าน''เอ'!A2")).toBe("ร้าน'เอ");
  });

  it("maps AD to column 30", () => {
    expect(columnIndexFromLetters("AC")).toBe(29);
    expect(columnIndexFromLetters("AD")).toBe(30);
  });

  it("computes extent for a single-cell anchor write", () => {
    expect(
      writeExtentFromRange("'po_documents'!AD1", [["quote_work_scope", "source", "created_at", "updated_at"]]),
    ).toEqual({ endColumn: 33, endRow: 1 });
  });

  it("builds resize requests when heal writes past grid limits", () => {
    const needs = gridNeedsForWrites([
      { range: "'po_documents'!AD1", values: [["a", "b", "c", "d"]] },
    ]);
    const requests = gridResizeRequests(
      [{ title: "po_documents", sheetId: 9, columnCount: 29, rowCount: 999 }],
      needs,
    );
    expect(requests).toHaveLength(1);
    expect(requests[0]?.updateSheetProperties.properties.gridProperties.columnCount).toBe(33);
  });
});