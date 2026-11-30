import { describe, expect, it } from "vitest";
import { inferVatModeFromMarkdown } from "@/lib/parse/vat-mode";

describe("inferVatModeFromMarkdown", () => {
  it("treats line totals as VAT-inclusive when they match the stated total", () => {
    const mode = inferVatModeFromMarkdown("NET TOTAL 38,520.00", [38520], 38520);
    expect(mode).toBe("inclusive");
  });

  it("respects explicit inclusive wording on the page", () => {
    const mode = inferVatModeFromMarkdown("ราคานี้รวมภาษีมูลค่าเพิ่ม 7% แล้ว", [1000], 1000);
    expect(mode).toBe("inclusive");
  });
});