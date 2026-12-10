import { describe, expect, it } from "vitest";
import { DATABASE_SHEET_TITLE } from "@/lib/sheet-title";

/** Guard: default/create path for home import save still uses the database sheet title. */
describe("home import sheet sync contract", () => {
  it("uses the canonical database sheet title", () => {
    expect(DATABASE_SHEET_TITLE).toBe("ฐานข้อมูลรวม");
  });
});