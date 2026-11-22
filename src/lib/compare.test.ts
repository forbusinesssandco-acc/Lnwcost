import { describe, expect, it } from "vitest";
import { analyzePrices } from "@/lib/compare";

describe("analyzePrices", () => {
  it("highlights the lowest supplier and a price increase for the same part", () => {
    const groups = analyzePrices([
      {
        supplierId: "a",
        supplierName: "ร้านเอ",
        itemName: "ลูกปืน 6205",
        standardUnit: "ชิ้น",
        unitPrice: "30.0000",
        recordedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        supplierId: "a",
        supplierName: "ร้านเอ",
        itemName: "ลูกปืน 6205",
        standardUnit: "ชิ้น",
        unitPrice: "35.0000",
        recordedAt: "2026-02-01T00:00:00.000Z",
      },
      {
        supplierId: "b",
        supplierName: "ร้านบี",
        itemName: "ลูกปืน6205",
        standardUnit: "ชิ้น",
        unitPrice: "28.0000",
        recordedAt: "2026-02-01T00:00:00.000Z",
      },
      {
        supplierId: "c",
        supplierName: "โรงงานซี",
        itemName: "มอเตอร์ 2 แรงม้า",
        standardUnit: "ชิ้น",
        unitPrice: "18000.0000",
        recordedAt: "2026-02-01T00:00:00.000Z",
      },
      {
        supplierId: "d",
        supplierName: "ร้านดี",
        itemName: "ลูกปืน 6205",
        standardUnit: "กก.",
        unitPrice: "1.0000",
        recordedAt: "2026-02-01T00:00:00.000Z",
      },
    ]);

    const bearing = groups.find((group) => group.standardUnit === "ชิ้น" && group.title.includes("6205"));
    expect(bearing?.bestSupplierId).toBe("b");
    expect(bearing?.bestPrice).toBe("28.0000");
    expect(bearing?.rows).toHaveLength(2);
    expect(bearing?.rows.find((row) => row.supplierId === "a")).toMatchObject({
      unitPrice: "35.0000",
      previousPrice: "30.0000",
      increased: true,
    });
    expect(bearing?.rows.find((row) => row.supplierId === "b")?.increased).toBe(false);

    expect(groups.some((group) => group.title.includes("มอเตอร์"))).toBe(true);
    expect(groups.some((group) => group.standardUnit === "กก.")).toBe(true);
    expect(bearing?.rows.some((row) => row.supplierId === "d")).toBe(false);
  });

  it("treats the same product code as one item even when the names differ", () => {
    const groups = analyzePrices([
      {
        supplierId: "a",
        supplierName: "ร้านเอ",
        itemName: "ESD RUBBER MAT 900*1300",
        sku: "P03221",
        standardUnit: "ชิ้น",
        unitPrice: "670.0000",
        recordedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        supplierId: "b",
        supplierName: "ร้านบี",
        itemName: "แผ่นยาง ESD 900x1300",
        sku: "P03221",
        standardUnit: "ชิ้น",
        unitPrice: "640.0000",
        recordedAt: "2026-02-01T00:00:00.000Z",
      },
      {
        supplierId: "c",
        supplierName: "ร้านซี",
        itemName: "ESD RUBBER MAT 900*1900",
        sku: "P03222",
        standardUnit: "ชิ้น",
        unitPrice: "980.0000",
        recordedAt: "2026-02-01T00:00:00.000Z",
      },
    ]);

    const sameCode = groups.filter((group) => group.rows.some((row) => row.unitPrice === "670.0000" || row.unitPrice === "640.0000"));
    expect(sameCode).toHaveLength(1);
    expect(sameCode[0]?.rows).toHaveLength(2);
    expect(groups.some((group) => group.rows.some((row) => row.unitPrice === "980.0000"))).toBe(true);
    expect(groups).toHaveLength(2);
  });
});
