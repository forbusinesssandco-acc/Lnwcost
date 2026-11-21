import { describe, expect, it } from "vitest";
import { parseTabular } from "@/lib/parse/tabular";

describe("parseTabular", () => {
  it("reads Thai headers for a quote line", () => {
    const parsed = parseTabular([
      ["ชื่อสินค้า", "จำนวน", "หน่วย", "จำนวนเงิน", "แถม"],
      ["มอเตอร์เกียร์", "1", "ตัว", "18,500.00", "0"],
      ["ลูกปืน 6205", "10", "ชิ้น", "3500", "1"],
    ]);

    expect(parsed.lines).toEqual([
      {
        rowId: "row-1",
        name: "มอเตอร์เกียร์",
        quantity: "1",
        unit: "ตัว",
        amount: "18500.00",
        freeQuantity: "0",
        isFreeGift: false,
      },
      {
        rowId: "row-2",
        name: "ลูกปืน 6205",
        quantity: "10",
        unit: "ชิ้น",
        amount: "3500",
        freeQuantity: "1",
        isFreeGift: false,
      },
    ]);
  });

  it("falls back to name, quantity, unit, and amount when there is no header", () => {
    const parsed = parseTabular([["สายพาน", "2.5", "เมตร", "450"]]);

    expect(parsed.lines[0]).toMatchObject({
      name: "สายพาน",
      quantity: "2.5",
      unit: "เมตร",
      amount: "450",
    });
  });
});
