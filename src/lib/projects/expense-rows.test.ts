import { describe, expect, it } from "vitest";
import {
  buildManualProjectCostRow,
  buildProjectCostRows,
  formatProjectPurchaseDate,
  nextProjectLineNo,
  paidWithMarkupTotal,
  displayProjectMoney,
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

  it("treats half-typed amounts as numbers instead of throwing", () => {
    const base = { lineNo: 1, name: "Part", quantity: "1", purchaseDate: "", supplier: "V", note: "", markupPct: 0 };
    expect(buildManualProjectCostRow({ ...base, unitExVat: "100", discount: "." })[8]).toBe("107.00");
    expect(buildManualProjectCostRow({ ...base, unitExVat: "1,000.", discount: "" })[8]).toBe("1070.00");
    expect(buildManualProjectCostRow({ ...base, unitExVat: ".", discount: "" })[8]).toBe("0.00");
  });

  it("computes paid with markup from percent", () => {
    expect(paidWithMarkupTotal("107", 20)).toBe("128.40");
    expect(paidWithMarkupTotal("107", 30)).toBe("139.10");
  });

  it("markup increment equals paid × pct% for any markup", () => {
    const row = buildManualProjectCostRow({
      lineNo: 1,
      name: "Part",
      quantity: "1",
      unitExVat: "100",
      discount: "0",
      purchaseDate: "03/11/2025",
      supplier: "Vendor",
      note: "",
      markupPct: 15,
    });
    expect(row[8]).toBe("107.00");
    expect(row[9]).toBe("123.05");
    expect(row[10]).toBe("16.05");
  });

  it("displayProjectMoney groups thousands with two decimals", () => {
    expect(displayProjectMoney("151091.08")).toBe("151,091.08");
    expect(displayProjectMoney("151091.0800")).toBe("151,091.08");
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
    expect(totals.vat7).toBe("8.40");
    expect(totals.afterMarkup).toBe("128.40");
  });

  it("matches pilot Excel row (formulas H–M, footer Vat 7% และรวม)", () => {
    const row = buildManualProjectCostRow({
      lineNo: 1,
      name: "Hoist",
      quantity: "2",
      unitExVat: "151091.08",
      discount: "",
      purchaseDate: "05/12/2025",
      supplier: "Vendor",
      note: "",
      markupPct: 20,
    });
    expect(displayProjectMoney(row[4]!)).toBe("10,576.38"); // H = G×7%
    expect(displayProjectMoney(row[5]!)).toBe("21,152.75"); // I = H×C
    expect(displayProjectMoney(row[6]!)).toBe("302,182.16"); // J = G×C
    expect(displayProjectMoney(row[8]!)).toBe("323,334.91"); // K = J+I
    expect(displayProjectMoney(row[9]!)).toBe("388,001.89"); // L = K×1.2
    expect(displayProjectMoney(row[10]!)).toBe("64,666.98"); // M = K×20%
    const totals = summarizeProjectExpenseRows([row]);
    expect(totals.vat7).toBe("25,383.30"); // Vat ที่รวมอยู่ใน L
    expect(totals.afterMarkup).toBe("388,001.89"); // คิด Vat ครั้งเดียว = L
  });

  it("stores markup % per row and adds Vat once on rows bought without Vat", () => {
    const row = buildManualProjectCostRow({ lineNo: 1, name: "Part", quantity: "1", unitExVat: "450", purchaseDate: "", supplier: "V", note: "", markupPct: 20, includeVat: false });
    expect(row[14]).toBe("20");
    const totals = summarizeProjectExpenseRows([row]);
    expect(totals.vat7).toBe("37.80");
    expect(totals.afterMarkup).toBe("577.80");
    expect(totals.markupOnly).toBe("90.00");
  });

  it("summary Vat 7% is the Vat already inside the marked-up total", () => {
    const row = buildManualProjectCostRow({
      lineNo: 1,
      name: "Hoist",
      quantity: "10",
      unitExVat: "151091.08",
      discount: "1000",
      purchaseDate: "05/12/2025",
      supplier: "Vendor",
      note: "",
      markupPct: 20,
    });
    const totals = summarizeProjectExpenseRows([row]);
    expect(totals.paid).toBe("1,615,674.56");
    expect(totals.vat7).toBe("126,838.00");
    expect(totals.afterMarkup).toBe("1,938,809.47");
  });
});