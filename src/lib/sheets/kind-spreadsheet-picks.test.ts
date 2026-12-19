import { describe, expect, it } from "vitest";
import { resolveDefaultKindSpreadsheetPick } from "@/lib/sheets/kind-spreadsheet-picks";

describe("resolveDefaultKindSpreadsheetPick", () => {
  it("prefers remembered kind sheet when still in picks", () => {
    const picks = [
      { id: "a", title: "ใบเสนอราคา" },
      { id: "b", title: "ใบเสนอราคา 2" },
    ];
    expect(resolveDefaultKindSpreadsheetPick(picks, "", "pqt")).toBe("a");
  });
});