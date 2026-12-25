import { describe, expect, it } from "vitest";
import { draftToPricing, pricingVatMode } from "@/lib/draft";
import type { DraftDocument } from "@/types/procurement";

const base: DraftDocument = {
  docId: "1",
  docType: "bill",
  docNumber: "",
  docDate: "2026-01-01",
  supplierName: "A",
  vatMode: "exclusive",
  billDiscount: "0",
  statedTotal: "1070",
  currency: "THB",
  source: "manual",
  contentHash: "h",
  note: "",
  lines: [
    {
      rowId: "l1",
      name: "x",
      quantity: "1",
      unit: "ชิ้น",
      amount: "1000",
      freeQuantity: "0",
      isFreeGift: false,
      sku: "",
      spec: "",
      unitPrice: "",
      lineDiscount: "",
      vatRate: "",
    },
  ],
  sellerAddress: "",
  sellerBranch: "",
  sellerBranchCode: "",
  sellerBranchExtra: "",
  sellerTaxId: "",
  sellerPhone: "",
  sellerMobile: "",
  sellerEmail: "",
  sellerWebsite: "",
  salesperson: "",
  customerName: "",
  customerAddress: "",
  customerBranch: "",
  customerBranchCode: "",
  customerTaxId: "",
  customerPhone: "",
  customerEmail: "",
  referenceNo: "",
  validityText: "",
  dueDate: "",
  whtAmount: "",
  paymentAmount: "",
  preparedBy: "",
  preparedAt: "",
  approvedBy: "",
  approvedAt: "",
  receivedBy: "",
  receivedAt: "",
};

describe("pricingVatMode", () => {
  it("infers exclusive when lines plus 7% match stated total", () => {
    expect(pricingVatMode(base)).toBe("exclusive");
    expect(draftToPricing(base).vatMode).toBe("exclusive");
  });
});