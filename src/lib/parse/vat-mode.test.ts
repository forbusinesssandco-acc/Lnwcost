import { describe, expect, it } from "vitest";
import { inferVatModeFromMarkdown, vatModeFromAmounts } from "@/lib/parse/vat-mode";

describe("vatModeFromAmounts", () => {
  it("keeps none when the draft was parsed as non-VAT", () => {
    expect(vatModeFromAmounts(1000, 1000, 0, "none")).toBe("none");
  });
});

describe("inferVatModeFromMarkdown", () => {
  it("treats line totals as VAT-inclusive when they match the stated total", () => {
    const mode = inferVatModeFromMarkdown("NET TOTAL 38,520.00", [38520], 38520);
    expect(mode).toBe("inclusive");
  });

  it("respects explicit inclusive wording on the page", () => {
    const mode = inferVatModeFromMarkdown("ราคานี้รวมภาษีมูลค่าเพิ่ม 7% แล้ว", [1000], 1000);
    expect(mode).toBe("inclusive");
  });

  it("keeps exclusive VAT when lines plus 7% match the grand total", () => {
    const mode = inferVatModeFromMarkdown(
      "ราคารวมภาษีมูลค่าเพิ่มแล้ว\nภาษีมูลค่าเพิ่ม 301.94\nรวมทั้งสิ้น 4,615.31",
      [3551.4, 850],
      4615.31,
      88.03,
    );
    expect(mode).toBe("exclusive");
  });
});