import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { detachOwnCompany } from "@/lib/companies/own-party";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import { displaySellerName, resolveSellerParty } from "@/lib/parties/seller-from-draft";
import { pdfLayoutPlainText } from "@/lib/pdf/layout-text";
import type { DraftDocument } from "@/types/procurement";

const po691Path =
  "C:/Users/chach/.cursor/projects/c-Projects-Lnwcost/attachments/a0605cca-b4e4-4c22-bd37-4f8577abe1e6/PO691222-01.pdf";

const companies = [{ legalName: "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด", taxId: "0105569018211" }];

function asDraft(supplierName: string, sellerTaxId: string, lines: DraftDocument["lines"]): DraftDocument {
  return {
    docId: "x",
    docType: "quote",
    docNumber: "PO691222-01",
    docDate: "2026-12-22",
    supplierName,
    sellerTaxId,
    vatMode: "exclusive",
    billDiscount: "0",
    statedTotal: "12358.50",
    currency: "THB",
    source: "pdf",
    contentHash: "h",
    note: "",
    lines,
  };
}

describe("issued PO691222 supplier display", () => {
  it("shows Swift after detach when settings tax is the buyer on the PO", async () => {
    if (!existsSync(po691Path)) return;
    const bytes = new Uint8Array(readFileSync(po691Path));
    const parsed = parseProcurementMarkdown(await pdfLayoutPlainText(bytes));
    const party = resolveSellerParty(
      detachOwnCompany(asDraft(parsed.meta.supplierName, parsed.meta.sellerTaxId, parsed.lines), companies),
      "PO691222-01.pdf",
      companies,
    );
    expect(displaySellerName(party).toLowerCase()).toContain("swift");

    const stale = resolveSellerParty(
      detachOwnCompany(
        asDraft(parsed.meta.supplierName, "0105569018211", parsed.lines),
        companies,
      ),
      "PO691222-01.pdf",
      companies,
    );
    expect(displaySellerName(stale).toLowerCase()).toContain("swift");

    const signatureParty = resolveSellerParty(
      detachOwnCompany(asDraft("ผู้มีอำนาจอนุมัติสั่งซื้อ", parsed.meta.sellerTaxId, parsed.lines), companies),
      "PO691222-01.pdf",
      companies,
    );
    expect(signatureParty.name).toBe("");
  }, 20000);
});
