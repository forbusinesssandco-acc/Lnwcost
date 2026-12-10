import { describe, expect, it } from "vitest";
import { driveFolderTitle, isOpaqueSpreadsheetLabel, linkedSheetTitle } from "@/lib/sync-target-labels";

describe("linkedSheetTitle", () => {
  const id = "10KZJFqIDpCJ6kTDu7SsxglcLPnMN_RHe44Oiz0bhvo8";

  it("never shows raw spreadsheet id", () => {
    expect(linkedSheetTitle([{ id, title: id }], id)).toBe("ฐานข้อมูลรวม");
    expect(linkedSheetTitle([], id)).toBe("ฐานข้อมูลรวม");
  });

  it("uses resolved title when provided", () => {
    expect(linkedSheetTitle([], id, "Lnwcost ข้อมูลจัดซื้อ")).toBe("Lnwcost ข้อมูลจัดซื้อ");
  });

  it("detects opaque labels", () => {
    expect(isOpaqueSpreadsheetLabel(id)).toBe(true);
    expect(isOpaqueSpreadsheetLabel("ข้อมูลจัดซื้อ")).toBe(false);
  });
});

describe("driveFolderTitle", () => {
  it("does not pretend a folder exists when the list is empty", () => {
    expect(driveFolderTitle([], "")).toBe("");
  });

  it("uses the picked folder name", () => {
    expect(driveFolderTitle([{ id: "f1", name: "ใบ PO 2568" }], "f1")).toBe("ใบ PO 2568");
  });
});