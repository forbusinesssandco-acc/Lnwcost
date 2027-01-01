import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { neutralizeXlsxFormulas } from "@/lib/sheets/neutralize-xlsx";

describe("neutralizeXlsxFormulas", () => {
  it("turns a formula cell into text", () => {
    const book = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([["ok"]]);
    sheet.B1 = { t: "n", f: "1+1", v: 2 };
    sheet["!ref"] = "A1:B1";
    XLSX.utils.book_append_sheet(book, sheet, "Sheet1");
    const raw = new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }));
    const next = XLSX.read(neutralizeXlsxFormulas(raw), { type: "array" });
    const cell = next.Sheets.Sheet1?.B1 as XLSX.CellObject;
    expect(cell.f).toBeUndefined();
    expect(String(cell.v)).toBe("'=1+1");
  });
});
