import { describe, expect, it } from "vitest";
import { detachOwnCompany } from "@/lib/companies/own-party";
import type { DraftDocument } from "@/types/procurement";

const company = { legalName: "บริษัท สยาม พรีซิชั่น จำกัด", taxId: "0105562098511" };

function draft(patch: Partial<DraftDocument>): DraftDocument {
  return {
    docId: "d1",
    docType: "quote",
    docNumber: "PO-1",
    docDate: "2026-11-25",
    supplierName: "",
    vatMode: "none",
    billDiscount: "0",
    statedTotal: "100",
    currency: "THB",
    source: "pdf",
    contentHash: "h",
    note: "",
    lines: [],
    ...patch,
  };
}

describe("detachOwnCompany", () => {
  it("uses the other party as the supplier when the parsed seller is the configured company", () => {
    const result = detachOwnCompany(
      draft({
        supplierName: "บริษัท สยาม พรีซิชั่น จำกัด",
        sellerTaxId: "0105562098511",
        sellerAddress: "ที่อยู่เรา",
        customerName: "ร้านอะไหล่",
        customerAddress: "ที่อยู่ร้าน",
        customerPhone: "0811111111",
      }),
      [company],
    );
    expect(result.supplierName).toBe("ร้านอะไหล่");
    expect(result.sellerAddress).toBe("ที่อยู่ร้าน");
    expect(result.sellerPhone).toBe("0811111111");
    expect(result.customerName).toBe("");
    expect(result.sellerTaxId).toBe("");
  });

  it("drops supplier fields that match the configured company and keeps line items", () => {
    const lines = draft({ supplierName: "บริษัทสยามพรีซิชั่นจำกัด" }).lines;
    const result = detachOwnCompany(
      draft({
        supplierName: "บริษัทสยามพรีซิชั่นจำกัด",
        sellerPhone: "020000000",
        lines: [{ rowId: "a", name: "น็อต", quantity: "1", unit: "ชิ้น", amount: "10", freeQuantity: "0", isFreeGift: false }],
      }),
      [company],
    );
    expect(result.supplierName).toBe("");
    expect(result.sellerPhone).toBe("");
    expect(result.lines).toHaveLength(1);
    expect(lines).toEqual([]);
  });

  it("leaves a different supplier in place", () => {
    const result = detachOwnCompany(draft({ supplierName: "ร้านอะไหล่", sellerTaxId: "0999999999999" }), [company]);
    expect(result.supplierName).toBe("ร้านอะไหล่");
  });

  it("keeps a different supplier name when the seller tax id was filled with our company tax", () => {
    const result = detachOwnCompany(
      draft({
        supplierName: "Swift engineering and service company limited",
        sellerTaxId: "0105562098511",
      }),
      [company],
    );
    expect(result.supplierName).toContain("Swift");
  });

  it("keeps vendor tax and address when only the parsed seller name matches the configured company", () => {
    const result = detachOwnCompany(
      draft({
        supplierName: "บริษัท สยาม พรีซิชั่น จำกัด",
        sellerTaxId: "0243556001142",
        sellerAddress: "88 ถนนรังสิต ปทุมธานี 12130",
        sellerPhone: "0812345678",
      }),
      [company],
    );
    expect(result.supplierName).toBe("");
    expect(result.sellerTaxId).toBe("0243556001142");
    expect(result.sellerAddress).toContain("12130");
    expect(result.sellerPhone).toBe("0812345678");
  });
});
