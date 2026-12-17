import { describe, expect, it } from "vitest";
import { formatThaiAreaSummary } from "@/lib/geo/thai-address-labels";

describe("formatThaiAreaSummary", () => {
  it("shows subdistrict with abbreviated admin labels", () => {
    const line = formatThaiAreaSummary({
      subdistrict: "บึงบำเหน็ต",
      district: "ลำลูกกา",
      province: "ปทุมธานี",
      postalCode: 12150,
    });
    expect(line).toBe("ต.บึงบำเหน็ต · อ.ลำลูกกา · จ.ปทุมธานี");
  });

  it("uses เขต for Bangkok districts", () => {
    const line = formatThaiAreaSummary({
      subdistrict: "บางมด",
      district: "จอมทอง",
      province: "กรุงเทพมหานคร",
      postalCode: 10150,
    });
    expect(line).toBe("แขวงบางมด · เขตจอมทอง · กรุงเทพมหานคร");
  });
});