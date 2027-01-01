import { describe, expect, it } from "vitest";
import { sheetFlagTrue } from "./sheet-flag";

describe("sheetFlagTrue", () => {
  it("accepts sheet TRUE and API true, and rejects other values", () => {
    expect(sheetFlagTrue("TRUE")).toBe(true);
    expect(sheetFlagTrue("true")).toBe(true);
    expect(sheetFlagTrue(" True ")).toBe(true);
    expect(sheetFlagTrue("FALSE")).toBe(false);
    expect(sheetFlagTrue("")).toBe(false);
    expect(sheetFlagTrue(undefined)).toBe(false);
  });
});
