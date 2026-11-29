import { describe, expect, it } from "vitest";
import {
  applySuggestedPairs,
  groupHeaderPages,
  mappingReady,
  pairHeaders,
  resolveAlias,
} from "@/lib/import/column-map";

describe("column-map", () => {
  it("maps Thai and English aliases without AI", () => {
    expect(resolveAlias("ผู้ขาย")).toBe("supplier_name");
    expect(resolveAlias("เลขที่")).toBe("doc_number");
    expect(resolveAlias("ชื่อสินค้า")).toBe("item_name");
    expect(resolveAlias("เลขบัญชี")).toBe("account_number");
    expect(resolveAlias("Supplier Name")).toBe("supplier_name");
    expect(resolveAlias("ชื่อซัพพลายเออร์")).toBe("supplier_name");
    expect(resolveAlias("ยอดตามเอกสาร")).toBe("stated_total");
    expect(resolveAlias("UOM")).toBe("original_unit");
    expect(resolveAlias("Invoice No.")).toBe("doc_number");
    expect(resolveAlias("Article Number")).toBe("sku");
    expect(resolveAlias("Qty Ordered")).toBe("original_qty");
    expect(resolveAlias("เลขใบกำกับ")).toBe("doc_number");
    expect(resolveAlias("printed unit price")).toBe("printed_unit_price");
  });

  it("marks sure pairs and leaves unknown headers unsure", () => {
    const pairs = pairHeaders(["ผู้ขาย", "เลขที่", "คอลัมน์แปลก"]);
    expect(pairs[0]).toMatchObject({ field: "supplier_name", confidence: "sure" });
    expect(pairs[1]).toMatchObject({ field: "doc_number", confidence: "sure" });
    expect(pairs[2]).toMatchObject({ field: null, confidence: "unsure" });
  });

  it("groups pages that share the same header row", () => {
    const groups = groupHeaderPages([
      { id: "a", title: "Sheet1", headers: ["ผู้ขาย", "เลขที่"] },
      { id: "b", title: "Sheet2", headers: ["ผู้ขาย", "เลขที่"] },
      { id: "c", title: "Other", headers: ["สินค้า", "จำนวน"] },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.pages).toHaveLength(2);
    expect(groups[1]?.pages).toHaveLength(1);
  });

  it("requires supplier name or document number before import", () => {
    expect(mappingReady(pairHeaders(["สินค้า", "จำนวน"]))).toBe(false);
    expect(mappingReady(pairHeaders(["ผู้ขาย", "สินค้า"]))).toBe(true);
    expect(mappingReady(pairHeaders(["เลขที่", "สินค้า"]))).toBe(true);
  });

  it("applies AI suggestions only on unsure columns", () => {
    const base = pairHeaders(["ผู้ขาย", "รหัสลูกค้าพิเศษ"]);
    const next = applySuggestedPairs(base, [
      { sourceIndex: 0, field: "customer_name" },
      { sourceIndex: 1, field: "reference_no" },
    ]);
    expect(next[0]?.field).toBe("supplier_name");
    expect(next[0]?.confidence).toBe("sure");
    expect(next[1]).toMatchObject({ field: "reference_no", confidence: "unsure" });
  });
});
