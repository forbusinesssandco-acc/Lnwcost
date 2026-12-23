import { describe, expect, it } from "vitest";
import { compareValue, formatSaveVsBaseline, lineQuantity, ranksByUnitPrice } from "@/lib/home-import/quote-view";
import type { QuoteView } from "@/lib/home-import/quote-view";

function quote(partial: Partial<QuoteView>): QuoteView {
  return {
    id: "q1",
    docId: "d1",
    docType: "quote",
    seller: "A",
    sellerAddress: "",
    sellerTaxId: "",
    sellerPhone: "",
    sellerMobile: "",
    sellerEmail: "",
    sellerContact: "",
    sellerBranch: "",
    sellerBranchCode: "",
    customerBranch: "",
    customerBranchCode: "",
    billDiscount: "0",
    vatMode: "exclusive",
    docNumber: "",
    referenceNo: "",
    note: "",
    fileName: "a.pdf",
    mimeType: "application/pdf",
    lines: [{ rowId: "r1", name: "x", sku: "", spec: "", quantity: "2", unit: "ชิ้น", lineAmount: "0", unitPrice: "0", printedUnitPrice: "0", discount: "0" }],
    total: 200,
    totalLabel: "200",
    ...partial,
  };
}

describe("home-import quote-view", () => {
  it("compares by unit when every quote has one line qty", () => {
    expect(ranksByUnitPrice([quote({ total: 100 }), quote({ total: 200 })])).toBe(true);
    expect(compareValue(quote({ total: 200 }), true)).toBe(100);
  });

  it("formatSaveVsBaseline returns null when not cheaper", () => {
    expect(formatSaveVsBaseline(100, 90)).toBeNull();
    expect(formatSaveVsBaseline(80, 100)?.pct).toBeTruthy();
  });

  it("lineQuantity requires single positive qty line", () => {
    expect(lineQuantity(quote({ lines: quote({}).lines }))).toBe(2);
    expect(lineQuantity(quote({ lines: [] }))).toBeNull();
  });
});