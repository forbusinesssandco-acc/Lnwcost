import { gateIssuedDocDocumentFields } from "@/lib/po/issued-doc-document-fields";
import type { IssuedDocFieldFlags } from "@/lib/po/issued-doc-fields";
import { buildPurchaseOrderPdf, loadPoFont } from "@/lib/po/pdf";
import type { BillingIncludedInvoice } from "@/lib/po/billing-note";
import type { PoCompany, PoLaunchLine, PoPartyLayout, PoSignatureSlot } from "@/lib/po/types";
import { poLineDescriptionForExport } from "@/lib/po/po-launch-line";

export type IssuedDocPreviewInput = {
  companyForPdf: PoCompany;
  issuedDocLayout?: string;
  logoPng: Uint8Array | null;
  promptPayQrPng: Uint8Array | null;
  partyLayout: PoPartyLayout;
  partySectionTitle: string;
  docTitle: string;
  signatureSlots: PoSignatureSlot[];
  issuerContactLabel: string;
  counterpartyContactLabel: string;
  dueDateLabel: string;
  companySignatureIndex: 0 | 1 | 2;
  number: string;
  docDate: string;
  deliveryDate: string;
  paymentTerms: string;
  customerReferenceNo: string;
  documentCopyLabel: string;
  docFields: IssuedDocFieldFlags;
  sellerName: string;
  sellerAddress: string;
  sellerTaxId: string;
  sellerPhonesForDoc: string;
  sellerEmail: string;
  sellerContact: string;
  lines: PoLaunchLine[];
  billDiscount: string;
  includeVat: boolean;
  remarks: string;
  quoteDoc: boolean;
  projectTitle?: string;
  quoteValidityText?: string;
  quoteDepositTerms?: string;
  quoteWorkScope?: string;
  billingDoc: boolean;
  billingIncludedInvoices?: BillingIncludedInvoice[];
  whtDoc: boolean;
  whtAmount?: string;
  checkPickupDate?: string;
  creditTerms?: string;
  billingReceivedDate?: string;
  taxInvoiceDoc: boolean;
  taxInvoiceBookNo?: string;
  counterpartyBranch?: string;
  issuerBranch?: string;
  issuerBranchName?: string;
  issuerBranchCode?: string;
  counterpartyBranchCode?: string;
  counterpartyBranchName?: string;
};

export async function buildIssuedDocPreviewPdf(input: IssuedDocPreviewInput): Promise<Uint8Array> {
  const font = await loadPoFont();
  const gated = gateIssuedDocDocumentFields(
    input.docFields,
    {
      paymentTerms: input.paymentTerms,
      deliveryDate: input.deliveryDate,
      customerReferenceNo: input.customerReferenceNo,
      documentCopyLabel: input.documentCopyLabel,
    },
    "pdf",
  );
  return buildPurchaseOrderPdf(
    {
      company: input.companyForPdf,
      issuedDocLayout: input.issuedDocLayout,
      logoPng: input.logoPng,
      signaturePng: null,
      partyLayout: input.partyLayout,
      partySectionTitle: input.partySectionTitle,
      docTitle: input.docTitle,
      signatureSlots: input.signatureSlots,
      issuerContactLabel: input.issuerContactLabel,
      counterpartyContactLabel: input.counterpartyContactLabel,
      dueDateLabel: input.dueDateLabel,
      companySignatureIndex: input.companySignatureIndex,
      number: input.number,
      docDate: input.docDate,
      deliveryDate: gated.deliveryDate ?? "",
      paymentTerms: gated.paymentTerms ?? "",
      customerReferenceNo: gated.customerReferenceNo,
      sellerName: input.sellerName,
      sellerAddress: input.sellerAddress,
      sellerTaxId: input.sellerTaxId,
      sellerPhone: input.sellerPhonesForDoc,
      sellerEmail: input.sellerEmail,
      sellerContact: input.sellerContact,
      lines: input.lines.map((row) => ({
        ...row,
        description: poLineDescriptionForExport(row),
      })),
      billDiscount: input.billDiscount.trim() || "0",
      includeVat: input.includeVat,
      remarks: input.remarks,
      projectTitle: input.quoteDoc ? input.projectTitle : undefined,
      quoteValidityText: input.quoteDoc ? input.quoteValidityText : undefined,
      quoteDepositTerms: input.quoteDoc ? input.quoteDepositTerms : undefined,
      quoteWorkScope: input.quoteDoc ? input.quoteWorkScope : undefined,
      billingIncludedInvoices: input.billingDoc ? input.billingIncludedInvoices : undefined,
      whtAmount: input.whtDoc ? input.whtAmount?.trim() || undefined : undefined,
      checkPickupDate: input.billingDoc ? input.checkPickupDate?.trim() || undefined : undefined,
      creditTerms: input.billingDoc ? input.creditTerms?.trim() || undefined : undefined,
      billingReceivedDate: input.billingDoc ? input.billingReceivedDate?.trim() || undefined : undefined,
      taxInvoiceBookNo: input.taxInvoiceDoc ? input.taxInvoiceBookNo?.trim() || undefined : undefined,
      counterpartyBranch: input.counterpartyBranch?.trim() || undefined,
      issuerBranch: input.issuerBranch?.trim() || undefined,
      issuerBranchName: input.issuerBranchName?.trim() || undefined,
      issuerBranchCode: input.issuerBranchCode?.trim() || undefined,
      counterpartyBranchCode: input.counterpartyBranchCode?.trim() || undefined,
      counterpartyBranchName: input.counterpartyBranchName?.trim() || undefined,
      documentCopyLabel: gated.documentCopyLabel,
      promptPayQrPng: input.docFields.paymentBlockPdf ? input.promptPayQrPng : null,
    },
    font,
  );
}