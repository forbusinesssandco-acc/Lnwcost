import { describe, expect, it } from "vitest";
import { parseSpreadsheetId, supplierIdFromName } from "@/lib/sheets/ids";

describe("parseSpreadsheetId", () => {
  it("reads an id from a Google Sheets link", () => {
    expect(
      parseSpreadsheetId("https://docs.google.com/spreadsheets/d/abc12345678901234567/edit#gid=0"),
    ).toBe("abc12345678901234567");
  });

  it("rejects text that is not a sheet id", () => {
    expect(parseSpreadsheetId("ไม่ใช่ลิงก์")).toBeNull();
    expect(parseSpreadsheetId("short")).toBeNull();
  });
});

describe("supplierIdFromName", () => {
  it("is stable for the same supplier name with different spacing", () => {
    expect(supplierIdFromName("ร้าน เอ")).toBe(supplierIdFromName("ร้านเอ"));
    expect(supplierIdFromName("ร้านเอ")).not.toBe(supplierIdFromName("ร้านบี"));
  });
});
