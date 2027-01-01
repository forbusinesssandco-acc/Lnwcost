import { describe, expect, it } from "vitest";
import { priceBill } from "@/lib/pricing-engine";

describe("priceBill", () => {
  it("prices a mixed machinery quote with exclusive VAT, a bill discount, and a free bearing", () => {
    const result = priceBill({
      vatMode: "exclusive",
      billDiscount: "500",
      statedTotal: "27766.50",
      lines: [
        {
          rowId: "motor",
          name: "มอเตอร์เกียร์ 2 แรงม้า",
          quantity: "1",
          unit: "ตัว",
          amount: "18500",
        },
        {
          rowId: "bearing",
          name: "ลูกปืน 6205",
          quantity: "10",
          unit: "ชิ้น",
          amount: "3500",
          freeQuantity: "1",
        },
        {
          rowId: "belt",
          name: "สายพาน",
          quantity: "2.5",
          unit: "เมตร",
          amount: "450",
        },
        {
          rowId: "labor",
          name: "ค่าแรงติดตั้ง",
          quantity: "1",
          unit: "งาน",
          amount: "4000",
        },
      ],
    });

    expect(result.canSync).toBe(true);
    expect(result.matches).toBe(true);
    expect(result.issues).toEqual([]);
    expect(result.calculatedTotal).toBe("27766.50");
    expect(result.vatAmount).toBe("1816.50");
    expect(result.netPreVat).toBe("25950.00");
    expect(result.difference).toBe("0.00");

    const [motor, bearing, belt, labor] = result.lines;
    expect(motor?.discountShare).toBe("349.72");
    expect(bearing?.discountShare).toBe("66.16");
    expect(belt?.discountShare).toBe("8.51");
    expect(labor?.discountShare).toBe("75.61");

    expect(motor?.netPreVat).toBe("18150.28");
    expect(bearing?.netPreVat).toBe("3433.84");
    expect(belt?.netPreVat).toBe("441.49");
    expect(labor?.netPreVat).toBe("3924.39");

    expect(motor).toMatchObject({
      originalUnit: "ตัว",
      standardUnit: "ชิ้น",
      standardQuantity: "1",
      effectiveUnitPrice: "18150.2836",
    });
    expect(bearing).toMatchObject({
      standardUnit: "ชิ้น",
      effectiveQuantity: "11",
      standardQuantity: "11",
      effectiveUnitPrice: "312.1670",
    });
    expect(belt).toMatchObject({
      standardUnit: "เมตร",
      standardQuantity: "2.5",
      effectiveUnitPrice: "176.5974",
    });
    expect(labor).toMatchObject({
      standardUnit: "งาน",
      standardQuantity: "1",
      effectiveUnitPrice: "3924.3856",
    });
  });

  it("converts an inclusive 7% line to a pre-VAT unit price and keeps the printed total", () => {
    const result = priceBill({
      vatMode: "inclusive",
      statedTotal: "107",
      lines: [
        { rowId: "a", name: "อะไหล่", quantity: "1", unit: "ชิ้น", amount: "107" },
      ],
    });

    expect(result.canSync).toBe(true);
    expect(result.netPreVat).toBe("100.00");
    expect(result.vatAmount).toBe("7.00");
    expect(result.calculatedTotal).toBe("107.00");
    expect(result.lines[0]?.effectiveUnitPrice).toBe("100.0000");
  });

  it("removes an inclusive bill discount before comparing the printed total", () => {
    const result = priceBill({
      vatMode: "inclusive",
      billDiscount: "10.70",
      statedTotal: "203.30",
      lines: [
        { rowId: "a", name: "ชุดซ่อม", quantity: "1", unit: "ชุด", amount: "214" },
      ],
    });

    expect(result.canSync).toBe(true);
    expect(result.calculatedTotal).toBe("203.30");
    expect(result.lines[0]?.effectiveUnitPrice).toBe("190.0000");
    expect(result.lines[0]?.standardUnit).toBe("ชุด");
  });

  it("spreads a free unit into the effective quantity", () => {
    const result = priceBill({
      vatMode: "none",
      statedTotal: "100",
      lines: [
        {
          rowId: "a",
          name: "ลูกปืน",
          quantity: "10",
          unit: "ชิ้น",
          amount: "100",
          freeQuantity: "1",
        },
      ],
    });

    expect(result.canSync).toBe(true);
    expect(result.calculatedTotal).toBe("100.00");
    expect(result.lines[0]?.effectiveUnitPrice).toBe("9.0909");
    expect(result.lines[0]?.standardQuantity).toBe("11");
  });

  it("folds a zero-amount gift line into the paid line of the same part", () => {
    const result = priceBill({
      vatMode: "none",
      statedTotal: "100",
      lines: [
        { rowId: "a", name: "ลูกปืน", quantity: "10", unit: "ชิ้น", amount: "100" },
        {
          rowId: "b",
          name: "ลูกปืน",
          quantity: "1",
          unit: "ชิ้น",
          amount: "0",
          isFreeGift: true,
        },
      ],
    });

    expect(result.canSync).toBe(true);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]?.rowId).toBe("a");
    expect(result.lines[0]?.freeQuantity).toBe("1");
    expect(result.lines[0]?.effectiveUnitPrice).toBe("9.0909");
  });

  it("converts a gram gift into the kilogram line before dividing the price", () => {
    const result = priceBill({
      vatMode: "none",
      statedTotal: "100",
      lines: [
        { rowId: "a", name: "จาระบี", quantity: "1", unit: "กก.", amount: "100" },
        {
          rowId: "b",
          name: "จาระบี",
          quantity: "500",
          unit: "กรัม",
          amount: "0",
          isFreeGift: true,
          giftOfRowId: "a",
        },
      ],
    });

    expect(result.canSync).toBe(true);
    expect(result.lines[0]?.standardQuantity).toBe("1.5");
    expect(result.lines[0]?.standardUnit).toBe("กก.");
    expect(result.lines[0]?.effectiveUnitPrice).toBe("66.6667");
  });

  it("prices 500 grams as a per-kilogram rate", () => {
    const result = priceBill({
      vatMode: "none",
      statedTotal: "80",
      lines: [
        { rowId: "a", name: "น้ำยา", quantity: "500", unit: "g", amount: "80" },
      ],
    });

    expect(result.lines[0]?.standardQuantity).toBe("0.5");
    expect(result.lines[0]?.standardUnit).toBe("กก.");
    expect(result.lines[0]?.effectiveUnitPrice).toBe("160.0000");
  });

  it("converts minutes into hours", () => {
    const result = priceBill({
      vatMode: "none",
      statedTotal: "90",
      lines: [
        { rowId: "a", name: "ค่าแรง", quantity: "90", unit: "นาที", amount: "90" },
      ],
    });

    expect(result.lines[0]?.standardQuantity).toBe("1.5");
    expect(result.lines[0]?.standardUnit).toBe("ชั่วโมง");
    expect(result.lines[0]?.effectiveUnitPrice).toBe("60.0000");
  });

  it("multiplies quantity and unit price without binary float drift", () => {
    const result = priceBill({
      vatMode: "none",
      statedTotal: "0.02",
      lines: [
        {
          rowId: "a",
          name: "เศษ",
          quantity: "0.1",
          unit: "ชิ้น",
          unitPrice: "0.2",
        },
      ],
    });

    expect(result.canSync).toBe(true);
    expect(result.lines[0]?.lineAmount).toBe("0.02");
    expect(result.calculatedTotal).toBe("0.02");
  });

  it("still syncs line items when the calculated total does not match the bill", () => {
    const result = priceBill({
      vatMode: "none",
      statedTotal: "100",
      lines: [
        { rowId: "a", name: "อะไหล่", quantity: "1", unit: "ชิ้น", amount: "200" },
      ],
    });

    expect(result.matches).toBe(false);
    expect(result.canSync).toBe(true);
    expect(result.calculatedTotal).toBe("200.00");
    expect(result.difference).toBe("100.00");
    expect(result.issues).toContain("total_mismatch");
  });

  it("blocks sync when the bill discount is larger than the merchandise", () => {
    const result = priceBill({
      vatMode: "none",
      billDiscount: "50",
      statedTotal: "0",
      lines: [
        { rowId: "a", name: "อะไหล่", quantity: "1", unit: "ชิ้น", amount: "10" },
      ],
    });

    expect(result.canSync).toBe(false);
    expect(result.issues).toContain("discount_exceeds_subtotal");
    expect(result.calculatedTotal).toBe("-40.00");
  });

  it("blocks sync when a line quantity is negative", () => {
    const result = priceBill({
      vatMode: "none",
      statedTotal: "-10",
      lines: [{ rowId: "a", name: "อะไหล่", quantity: "-1", unit: "ชิ้น", amount: "-10" }],
    });
    expect(result.canSync).toBe(false);
    expect(result.issues).toContain("invalid_number");
  });

  it("blocks sync when a paid line has no effective quantity", () => {
    const result = priceBill({
      vatMode: "none",
      statedTotal: "10",
      lines: [
        { rowId: "a", name: "อะไหล่", quantity: "0", unit: "ชิ้น", amount: "10" },
      ],
    });

    expect(result.canSync).toBe(false);
    expect(result.issues).toContain("zero_effective_quantity");
  });

  it("blocks sync for an empty document", () => {
    const result = priceBill({
      vatMode: "none",
      statedTotal: "0",
      lines: [],
    });

    expect(result.canSync).toBe(false);
    expect(result.issues).toContain("empty_document");
  });
});
