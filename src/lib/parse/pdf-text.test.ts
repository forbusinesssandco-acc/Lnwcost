import { describe, expect, it } from "vitest";
import { parsePdfText } from "@/lib/parse/pdf-text";

describe("parsePdfText", () => {
  it("converts tabular text lines without using a model", () => {
    const parsed = parsePdfText(
      ["มอเตอร์เกียร์ 1 ตัว 18,500.00", "สายพาน 2.5 เมตร 450.00", "หมายเหตุ ด่วน"].join("\n"),
    );

    expect(parsed.lines.map((line) => [line.name, line.quantity, line.unit, line.amount])).toEqual([
      ["มอเตอร์เกียร์", "1", "ตัว", "18500.00"],
      ["สายพาน", "2.5", "เมตร", "450.00"],
    ]);
    expect(parsed.warnings).toEqual(["อ่านบรรทัดนี้ไม่ได้: หมายเหตุ ด่วน"]);
  });
});
