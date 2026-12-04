import { describe, expect, it } from "vitest";
import { markupIncrementHint, markupTotalHint, rowCalcHint } from "@/lib/projects/expense-calc-hints";

describe("expense calc hints", () => {
  it("uses markup percent from field in hover formula", () => {
    expect(markupTotalHint(20)).toBe("ยอดบวกเพิ่ม = ยอดจ่ายจริง + (ยอดจ่ายจริง × 20%)");
    expect(markupIncrementHint(20)).toBe("ส่วนที่บวกเพิ่ม = ยอดจ่ายจริง × 20%");
    expect(markupIncrementHint(15.5)).toBe("ส่วนที่บวกเพิ่ม = ยอดจ่ายจริง × 15.5%");
  });

  it("groups paid formula with parentheses", () => {
    expect(rowCalcHint(8)).toContain("ยอดจ่ายจริง = (");
    expect(rowCalcHint(8)).toContain("− ส่วนลด");
  });
});