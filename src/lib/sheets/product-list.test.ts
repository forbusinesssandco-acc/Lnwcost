import { describe, expect, it } from "vitest";
import { buildProductList, filterProductList, productGroupKey } from "./product-list";

describe("productGroupKey", () => {
  it("prefers match_key over name", () => {
    expect(productGroupKey("mk-1", "Pump", "a")).toBe("mk:mk-1");
  });
});

describe("buildProductList", () => {
  it("keeps latest recorded_at per product", () => {
    const history = [
      {
        doc_id: "d1",
        item_row_id: "l1",
        item_name: "มอเตอร์",
        match_key: "m1",
        standard_unit: "ตัว",
        effective_unit_price: "100",
        supplier_name: "A",
        recorded_at: "2024-01-01T00:00:00.000Z",
      },
      {
        doc_id: "d2",
        item_row_id: "l2",
        item_name: "มอเตอร์",
        match_key: "m1",
        standard_unit: "ตัว",
        effective_unit_price: "120",
        supplier_name: "B",
        recorded_at: "2025-06-01T00:00:00.000Z",
      },
    ];
    const lines = [
      { doc_id: "d2", item_row_id: "l2", spec: "3HP" },
    ];
    const list = buildProductList(history, lines);
    expect(list).toHaveLength(1);
    expect(list[0]?.effectiveUnitPrice).toBe("120");
    expect(list[0]?.spec).toBe("3HP");
    expect(list[0]?.recordedAt).toContain("2025");
  });
});

describe("filterProductList", () => {
  it("matches supplier name", () => {
    const items = [
      {
        productKey: "a",
        itemName: "X",
        spec: "",
        standardUnit: "",
        effectiveUnitPrice: "",
        supplierName: "บริษัท ทดสอบ",
        recordedAt: "",
      },
    ];
    expect(filterProductList(items, "ทดสอบ")).toHaveLength(1);
    expect(filterProductList(items, "ไม่มี")).toHaveLength(0);
  });
});