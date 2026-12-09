import { describe, expect, it } from "vitest";
import { gateIssuedDocDocumentFields } from "@/lib/po/issued-doc-document-fields";
import { issuedDocFields } from "@/lib/po/issued-doc-fields";

const sample = {
  paymentTerms: "โอน",
  deliveryDate: "2026-01-01",
  customerReferenceNo: "QT-1",
  documentCopyLabel: "ต้นฉบับ",
};

describe("gateIssuedDocDocumentFields", () => {
  it("strips payment terms for delivery notes on sheet", () => {
    const flags = issuedDocFields("dn");
    const out = gateIssuedDocDocumentFields(flags, sample, "sheet");
    expect(out.paymentTerms).toBeUndefined();
    expect(out.deliveryDate).toBe(sample.deliveryDate);
  });

  it("keeps copy label only for tax invoices", () => {
    expect(gateIssuedDocDocumentFields(issuedDocFields("inv"), sample, "pdf").documentCopyLabel).toBe(
      "ต้นฉบับ",
    );
    expect(gateIssuedDocDocumentFields(issuedDocFields("pqt"), sample, "pdf").documentCopyLabel).toBeUndefined();
  });
});