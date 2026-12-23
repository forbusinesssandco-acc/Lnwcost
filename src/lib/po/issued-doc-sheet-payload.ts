import type { BillingIncludedInvoice } from "@/lib/po/billing-note";
import {
  storedPartyPhonesField,
  storedThaiPhone,
  storedThaiTaxId,
} from "@/lib/format/stored-identifiers";
import { gateIssuedDocDocumentFields } from "@/lib/po/issued-doc-document-fields";
import type { IssuedDocFieldFlags } from "@/lib/po/issued-doc-fields";
import { signatureDatesForSheet, type SignatureSlotEditorDraft } from "@/lib/po/signature-slots";
import type { IssuedDocKind } from "@/constants/sheets";
import type { IssuedDocSheetInput } from "@/lib/sheets/build-issued-doc";
import type { PoLaunchLine } from "@/lib/po/types";
import type { PoCompany } from "@/lib/po/types";
import { poLineDescriptionForExport, qtyOf } from "@/lib/po/po-launch-line";

export function buildIssuedDocSheetPayload(options: {
  company: { id: string };
  companyForPdf: PoCompany;
  docFields: IssuedDocFieldFlags;
  issuedDocKind: IssuedDocKind;
  number: string;
  docDate: string;
  paymentTerms: string;
  deliveryDate: string;
  customerReferenceNo: string;
  documentCopyLabel: string;
  billingIncludedInvoices?: BillingIncludedInvoice[];
  billingDoc: boolean;
  whtDoc: boolean;
  taxInvoiceDoc: boolean;
  quoteDoc: boolean;
  whtAmount: string;
  checkPickupDate: string;
  billingReceivedDate: string;
  creditTerms: string;
  taxInvoiceBookNo: string;
  counterpartyBranch: string;
  issuerBranch: string;
  issuerBranchName: string;
  issuerBranchCode: string;
  counterpartyBranchCode: string;
  counterpartyBranchName: string;
  signatureSlots: SignatureSlotEditorDraft[] | null;
  companySignatureIndex: 0 | 1 | 2;
  remarks: string;
  includeVat: boolean;
  driveUrl: string;
  sellerName: string;
  sellerAddress: string;
  sellerTaxId: string;
  sellerPhonesForDoc: string;
  sellerEmail: string;
  sellerContact: string;
  projectTitle: string;
  quoteValidityText: string;
  quoteDepositTerms: string;
  quoteWorkScope: string;
  serializeBillingIncludedInvoices: (rows: BillingIncludedInvoice[]) => string;
  billDiscount: string;
  lines: PoLaunchLine[];
}): IssuedDocSheetInput | null {
  if (!options.company || !options.companyForPdf) return null;
  const gated = gateIssuedDocDocumentFields(
    options.docFields,
    {
      paymentTerms: options.paymentTerms,
      deliveryDate: options.deliveryDate,
      customerReferenceNo: options.customerReferenceNo,
      documentCopyLabel: options.documentCopyLabel,
    },
    "sheet",
  );
  return {
    companyId: options.company.id,
    kind: options.issuedDocKind,
    docNumber: options.number.trim(),
    docDate: options.docDate,
    deliveryDate: gated.deliveryDate,
    paymentTerms: gated.paymentTerms,
    referenceNo: gated.customerReferenceNo,
    includedInvoicesJson: options.billingDoc
      ? options.serializeBillingIncludedInvoices(options.billingIncludedInvoices ?? []) || undefined
      : undefined,
    whtAmount: options.whtDoc ? options.whtAmount.trim() || undefined : undefined,
    checkPickupDate: options.billingDoc ? options.checkPickupDate.trim() || undefined : undefined,
    billingReceivedDate: options.billingDoc ? options.billingReceivedDate.trim() || undefined : undefined,
    creditTerms: options.billingDoc ? options.creditTerms.trim() || undefined : undefined,
    taxInvoiceBookNo: options.taxInvoiceDoc ? options.taxInvoiceBookNo.trim() || undefined : undefined,
    counterpartyBranch: options.counterpartyBranch.trim() || undefined,
    issuerBranch: options.issuerBranch.trim() || undefined,
    issuerBranchName: options.issuerBranchName.trim() || undefined,
    issuerBranchCode: options.issuerBranchCode.trim() || undefined,
    counterpartyBranchCode: options.counterpartyBranchCode.trim() || undefined,
    counterpartyBranchName: options.counterpartyBranchName.trim() || undefined,
    documentCopyLabel: gated.documentCopyLabel,
    signatureDates: options.signatureSlots
      ? signatureDatesForSheet(options.signatureSlots, options.companySignatureIndex)
      : undefined,
    remarks: options.remarks,
    billDiscount: options.docFields.linePricing ? options.billDiscount.trim() || "0" : "0",
    includeVat: options.includeVat,
    driveUrl: options.driveUrl,
    partyName: options.sellerName.trim(),
    partyAddress: options.sellerAddress.trim(),
    partyTaxId: storedThaiTaxId(options.sellerTaxId.trim()),
    partyPhone: storedPartyPhonesField(options.sellerPhonesForDoc),
    partyEmail: options.sellerEmail.trim(),
    partyContact: options.sellerContact.trim(),
    companyName: options.companyForPdf.legalName.trim(),
    companyAddress: options.companyForPdf.address.trim(),
    companyTaxId: storedThaiTaxId(options.companyForPdf.taxId.trim()),
    companyPhone: storedThaiPhone(options.companyForPdf.phone.trim()),
    companyEmail: options.companyForPdf.email.trim(),
    buyerName: options.companyForPdf.buyerName.trim(),
    projectTitle: options.quoteDoc ? options.projectTitle.trim() : undefined,
    quoteValidityText: options.quoteDoc ? options.quoteValidityText.trim() : undefined,
    quoteDepositTerms: options.quoteDoc ? options.quoteDepositTerms.trim() : undefined,
    quoteWorkScope: options.quoteDoc ? options.quoteWorkScope.trim() : undefined,
    lines: options.lines
      .filter((line) => line.description.trim() && qtyOf(line.quantity) > 0)
      .map((line) => ({
        id: line.id,
        description: poLineDescriptionForExport(line).trim(),
        quantity: line.quantity.trim(),
        unit: line.unit.trim(),
        unitPrice: line.unitPrice.trim(),
        discount: line.discount.trim() || "0",
        itemKind: line.itemKind?.trim() || undefined,
        itemCategory: line.itemCategory?.trim() || undefined,
      })),
  };
}