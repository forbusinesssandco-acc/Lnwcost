import { describe, expect, it } from "vitest";
import { compactThai, postalMapFromPdfText } from "./thailandpost-pdf-postal.mjs";

describe("postalMapFromPdfText", () => {
  it("finds a 5-digit postal near a subdistrict name in compact text", () => {
    const pdf = compactThai("เขตพระนคร แขวงพระบรมมหาราชวัง 10200 อื่นๆ");
    const map = postalMapFromPdfText(pdf, [
      { code: "100101", subdistrict: "พระบรมมหาราชวัง", district: "พระนคร", province: "กรุงเทพมหานคร" },
    ]);
    expect(map["100101"]).toContain("10200");
  });
});