import { describe, expect, it } from "vitest";
import { headerLabelTh } from "@/constants/sheet-labels";
import { planThaiLabelRowDeletes } from "@/lib/sheets/remove-thai-label-rows";
import { isThaiLabelRow } from "@/lib/sheets/sheet-header-rows";

describe("planThaiLabelRowDeletes", () => {
  it("targets tabs with standard Thai label row only", () => {
    const headers = ["supplier_id", "supplier_name", "tax_id"];
    const thai = headers.map((key) => headerLabelTh(key));
    expect(isThaiLabelRow(headers, thai)).toBe(true);
    const sheets = [
      { title: "suppliers", sheetId: 1 },
      { title: "notes", sheetId: 2 },
    ];
    const prefixes = new Map<string, string[][]>([
      ["suppliers", [headers, thai]],
      ["notes", [["memo"], ["บันทึกสั้น ๆ"]]],
    ]);
    const targets = planThaiLabelRowDeletes(sheets, prefixes);
    expect(targets.map((s) => s.title)).toEqual(["suppliers"]);
  });
});