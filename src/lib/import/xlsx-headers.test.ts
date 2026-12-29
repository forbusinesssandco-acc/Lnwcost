import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { XLSX_HEADER_PREVIEW_SHEET_ROWS, xlsxHeaderPages } from "@/lib/import/xlsx-headers";

describe("xlsxHeaderPages", () => {
  it("reads only the first preview rows, not the whole sheet", () => {
    const rows: string[][] = [["ชื่อซัพพลายเออร์", "เลขที่ใบ"]];
    for (let i = 1; i < 50; i += 1) rows.push([`supplier-${i}`, `DOC-${i}`]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), "Data");
    const bytes = new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }));

    const pages = xlsxHeaderPages(bytes);
    expect(pages).toHaveLength(1);
    expect(pages[0]?.headers).toEqual(["ชื่อซัพพลายเออร์", "เลขที่ใบ"]);
    expect(pages[0]?.sampleRows?.length ?? 0).toBeLessThanOrEqual(XLSX_HEADER_PREVIEW_SHEET_ROWS - 1);
  });
});