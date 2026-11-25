import { describe, expect, it } from "vitest";
import { displaySellerName, isPoorSupplierLabel, resolveSellerParty } from "@/lib/parties/seller-from-draft";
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
  it("rejects filenames and bare document codes as supplier labels", () => {
    const base = draft({});
    expect(isPoorSupplierLabel("PO691120-01.pdf", base, "PO691120-01.pdf")).toBe(true);
    expect(isPoorSupplierLabel("PO691120-01", base)).toBe(true);
    expect(isPoorSupplierLabel("บริษัท เอ จำกัด", base)).toBe(false);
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