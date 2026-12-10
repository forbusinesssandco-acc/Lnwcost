import { describe, expect, it } from "vitest";
import { uniqueSheetTitle } from "@/lib/sheet-title";

describe("uniqueSheetTitle", () => {
  it("keeps the base when Drive has no file with that exact name", () => {
    expect(uniqueSheetTitle("ฐานข้อมูลรวม", ["ชีตอื่น", "ฐานข้อมูลรวม 2"])).toBe("ฐานข้อมูลรวม");
  });

  it("adds a suffix only when the base name is already taken", () => {
    expect(uniqueSheetTitle("ฐานข้อมูลรวม", ["ฐานข้อมูลรวม"])).toBe("ฐานข้อมูลรวม 2");
    expect(uniqueSheetTitle("ฐานข้อมูลรวม", ["ฐานข้อมูลรวม", "ฐานข้อมูลรวม 2"])).toBe("ฐานข้อมูลรวม 3");
  });
});
