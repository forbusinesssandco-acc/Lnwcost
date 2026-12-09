import { describe, expect, it } from "vitest";
import { ISSUED_DOC_FIELDS } from "@/lib/po/issued-doc-fields";

describe("issued doc field surfaces", () => {
  it("keeps tax-invoice copy label and two-slot footer only", () => {
    expect(ISSUED_DOC_FIELDS.inv.documentCopyLabel).toBe(true);
    expect(ISSUED_DOC_FIELDS.inv.paymentBlockPdf).toBe(false);
  });

  it("omits pricing and payment terms on delivery note", () => {
    expect(ISSUED_DOC_FIELDS.dn.linePricing).toBe(false);
    expect(ISSUED_DOC_FIELDS.dn.paymentTerms).toBe(false);
    expect(ISSUED_DOC_FIELDS.dn.includeVatToggle).toBe(false);
  });

  it("omits purchase-side customer reference on PO", () => {
    expect(ISSUED_DOC_FIELDS.po.customerReferenceNo).toBe(false);
  });

  it("shows payment block on quote and billing only among common sales docs", () => {
    expect(ISSUED_DOC_FIELDS.pqt.paymentBlockPdf).toBe(true);
    expect(ISSUED_DOC_FIELDS.bn.paymentBlockPdf).toBe(true);
    expect(ISSUED_DOC_FIELDS.rcpt.paymentBlockPdf).toBe(false);
  });
});