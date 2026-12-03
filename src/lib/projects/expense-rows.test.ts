import { describe, expect, it } from "vitest";
import {
  buildManualProjectCostRow,
  buildProjectCostRows,
  formatProjectPurchaseDate,
  nextProjectLineNo,
  paidWithMarkupTotal,
  summarizeProjectExpenseRows,
} from "@/lib/projects/expense-rows";
import type { PricingResult } from "@/lib/pricing-engine";
import type { DraftDocument } from "@/types/procurement";

const baseDoc: DraftDocument = {
  docId: "doc:test12345678",
  docType: "bill",
  docNumber: "INV-1",
  docDate: "2025-11-03",
  supplierName: "Mizumi",
  vatMode: "exclusive",
  billDiscount: "0",
  statedTotal: "107",
  currency: "THB",
  source: "manual",
  contentHash: "a".repeat(64),
  note: "",
  lines: [
    {
      rowId: "line1",
      name: "Connector",
      quantity: "1",
      unit: "ชิ้น",
      amount: "100",
      freeQuantity: "0",
      isFreeGift: false,
    },
  ],
};

const pricing: PricingResult = {
  lines: [
    {
      rowId: "line1",
      name: "Connector",
      originalQuantity: "1",
      originalUnit: "ชิ้น",
      freeQuantity: "0",
      effectiveQuantity: "1",
      standardQuantity: "1",
      standardUnit: "ชิ้น",
      lineAmount: "100",
      discountShare: "0",
      netPreVat: "100",
      effectiveUnitPrice: "100",
      matchKey: "connector",
      isGiftOnly: false,
    },
  ],
  subtotalPreVat: "100",
  discountPreVat: "0",
  netPreVat: "100",
  vatAmount: "7",
  calculatedTotal: "107",
  statedTotal: "107",
  difference: "0",
  matches: true,
  canSync: true,
  issues: [],
};

describe("project expense rows", () => {
  it("formats purchase date as DD/MM/YYYY", () => {
    expect(formatProjectPurchaseDate("2025-11-03")).toBe("03/11/2025");
  });

  it("counts next line number after header row", () => {
    expect(
      nextProjectLineNo([
        ["ลำดับ", "รายละเอียด"],
        ["1", "Part A"],
      ]),
    ).toBe(2);
  });

  it("builds one row with 20% markup", () => {
    const rows = buildProjectCostRows(baseDoc, pricing, {
      startNo: 1,
      markupPct: 20,
      purchaseDate: "03/11/2025",
      supplier: "Mizumi",
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.[1]).toBe("Connector");
    expect(rows[0]?.[9]).toBe("128.40");
    expect(rows[0]?.[10]).toBe("21.40");
  });

  it("subtracts manual discount from paid total", () => {
    const row = buildManualProjectCostRow({
      lineNo: 1,
      name: "Part",
      quantity: "1",
      unitExVat: "100",
      discount: "10",
      purchaseDate: "03/11/2025",
      supplier: "Vendor",
      note: "",
      markupPct: 0,
    });
    expect(row[7]).toBe("10.00");
    expect(row[8]).toBe("97.00");
  });

  it("computes paid with markup from percent", () => {
    expect(paidWithMarkupTotal("107", 20)).toBe("128.40");
    expect(paidWithMarkupTotal("107", 30)).toBe("139.10");
  });

  it("summarizes Vat 7% and grand total from expense rows", () => {
    const rows = buildProjectCostRows(baseDoc, pricing, {
      startNo: 1,
      markupPct: 20,
      purchaseDate: "03/11/2025",
      supplier: "Mizumi",
    });
    const totals = summarizeProjectExpenseRows(rows);
    expect(totals.subtotal).toBe("100.00");
    expect(totals.paid).toBe("107.00");
    expect(totals.vat7).toBe("207.00");
    expect(totals.grandTotal).toBe("228.40");
  });
});