import { describe, expect, it } from "vitest";
import { uniqueSheetTitle } from "@/lib/sheet-title";

describe("uniqueSheetTitle", () => {
  it("keeps the base when Drive has no file with that exact name", () => {
    expect(uniqueSheetTitle("ฐานข้อมูล", ["ชีตอื่น", "ฐานข้อมูล 2"])).toBe("ฐานข้อมูล");
  });

  it("adds a suffix only when the base name is already taken", () => {
    expect(uniqueSheetTitle("ฐานข้อมูล", ["ฐานข้อมูล"])).toBe("ฐานข้อมูล 2");
    expect(uniqueSheetTitle("ฐานข้อมูล", ["ฐานข้อมูล", "ฐานข้อมูล 2"])).toBe("ฐานข้อมูล 3");
  });
});
