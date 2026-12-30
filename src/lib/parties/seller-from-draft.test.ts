import { describe, expect, it } from "vitest";
import { contactPersonOnly, displaySellerName, isPoorSupplierLabel, resolveSellerParty } from "@/lib/parties/seller-from-draft";
import type { DraftDocument } from "@/types/procurement";

function draft(patch: Partial<DraftDocument>): DraftDocument {
  return {
    docId: "d1",
    docType: "quote",
    docNumber: "PO691120-01",
    docDate: "",
    supplierName: "",
    vatMode: "none",
    billDiscount: "0",
    statedTotal: "0",
    currency: "THB",
    source: "pdf",
    contentHash: "h",
    note: "",
    lines: [],
    ...patch,
  };
}

describe("seller-from-draft", () => {
  it("rejects spoken baht totals masquerading as a contact name", () => {
    expect(
      contactPersonOnly("หนึ่งแสนหกหมื่นหนึ่งพันหกร้อยหกสิบเจ็ดบาทสี่สิบหกสตางค์"),
    ).toBe("");
  });

  it("keeps the contact person and drops delivery lead time", () => {
    expect(
      contactPersonOnly("คณะกรรมการจัดซื้อเครื่องจักรฝ่ายผลิต ระยะเวลาจัดส่ง: 75-90 วัน หลังได้รับใบสั่งซื้อ"),
    ).toBe("คณะกรรมการจัดซื้อเครื่องจักรฝ่ายผลิต");
    const party = resolveSellerParty(
      draft({
        supplierName: "บริษัท เอ จำกัด",
        salesperson: "คุณสมชาย ระยะเวลาจัดส่ง: 30 วัน",
      }),
    );
    expect(party.contact).toBe("คุณสมชาย");
  });

  it("rejects filenames and bare document codes as supplier labels", () => {
    const base = draft({});
    expect(isPoorSupplierLabel("PO691120-01.pdf", base, "PO691120-01.pdf")).toBe(true);
    expect(isPoorSupplierLabel("PO691120-01", base)).toBe(true);
    expect(isPoorSupplierLabel("บริษัท เอ จำกัด", base)).toBe(false);
    expect(isPoorSupplierLabel("ผู้มีอำนาจอนุมัติสั่งซื้อ", base)).toBe(true);
  });

  it("keeps Swift when seller tax id matches the configured company", () => {
    const party = resolveSellerParty(
      draft({
        supplierName: "Swift engineering and service company limited",
        sellerTaxId: "0105562098511",
      }),
      "PO691222-01.pdf",
      [{ legalName: "บริษัท สยาม พรีซิชั่น จำกัด", taxId: "0105562098511" }],
    );
    expect(party.name.toLowerCase()).toContain("swift");
    expect(party.taxId).toBe("");
  });

  it("resolves vendor from payments when supplier name is empty", () => {
    const party = resolveSellerParty(
      draft({
        payments: [{ rowId: "p1", bankName: "SCB", accountType: "", accountNumber: "1", accountName: "หจก. สหรุ่งเรืองวิศวกรรม" }],
      }),
      "PO691120-01.pdf",
    );
    expect(party.name).toBe("หจก. สหรุ่งเรืองวิศวกรรม");
    expect(displaySellerName(party)).toBe("หจก. สหรุ่งเรืองวิศวกรรม");
  });
});