import { composeAddress } from "@/lib/geo/structured-address";
import { foldBranchNameIntoBranch } from "@/lib/party-branch";
import type { IssuedDocKind } from "@/constants/sheets";
import { todayIsoDate } from "@/lib/dates";
import { Decimal, money, tryDec, unitPrice } from "@/lib/money";
import { parseBillingIncludedInvoicesJson } from "@/lib/po/billing-note";
import { issuedDocFields } from "@/lib/po/issued-doc-fields";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";
import { splitPoLineDescription } from "@/lib/line-item-display";
import { formatPartyPhoneDisplay } from "@/lib/parties/format-phones";
import type { PoLaunch, PoLaunchLine } from "@/lib/po/types";

const VAT_MULTIPLIER = new Decimal(107).div(100);

export type IssuedDocDetailPayload = {
  salesDocId: string;
  companyId: string;
  kind: string;
  docNumber: string;
  docDate: string;
  includeVat: boolean;
  billDiscount: string;
  paymentTerms: string;
  dueDate: string;
  customerReferenceNo: string;
  statedTotal: string;
  includedInvoicesJson: string;
  whtAmount: string;
  checkPickupDate: string;
  billingReceivedDate: string;
  creditTerms: string;
  taxInvoiceBookNo: string;
  counterpartyBranch: string;
  issuerBranch: string;
  issuerBranchCode: string;
  counterpartyBranchCode: string;
  documentCopyLabel: string;
  signatureDates: [string, string, string];
  remarks: string;
  projectTitle: string;
  quoteValidityText: string;
  quoteDepositTerms: string;
  quoteWorkScope: string;
  counterpartyName: string;
  counterpartyAddress: string;
  counterpartyTaxId: string;
  counterpartyPhone: string;
  counterpartyEmail: string;
  counterpartyContact: string;
  lines: {
    itemRowId: string;
    description: string;
    quantity: string;
    unit: string;
    unitPrice: string;
    discount: string;
    itemKind: string;
    itemCategory: string;
  }[];
};

function text(value?: string): string {
  return value?.trim() ?? "";
}

function mergeRemarks(sourceKind: string, sourceNumber: string, existing: string): string {
  const ref =
    sourceNumber.trim() !== ""
      ? `อ้างอิง${issuedDocKindLabel(sourceKind)} ${sourceNumber.trim()}`
      : "";
  const prior = text(existing);
  if (!ref) return prior;
  if (!prior) return ref;
  if (prior.includes(sourceNumber.trim())) return prior;
  return `${ref}\n${prior}`;
}

function vatModeOf(vatMode: string | undefined): string {
  return text(vatMode).toLowerCase();
}

function vatInclusiveFromMode(vatMode: string | undefined): boolean {
  return vatModeOf(vatMode) !== "none";
}

/** Issued docs price exclusive; inclusive sheet rows store VAT-in unit prices. */
function exclusiveAmountFromMode(value: string, vatMode: string | undefined, asUnitPrice: boolean): string {
  if (vatModeOf(vatMode) !== "inclusive") return value;
  if (!text(value)) return value;
  const amount = tryDec(value.replace(/,/g, ""));
  if (!amount) return value;
  const exclusive = amount.div(VAT_MULTIPLIER);
  return asUnitPrice ? unitPrice(exclusive) : money(exclusive);
}

/** แถวชีต → payload สำหรับ client (ใช้ทั้ง API และทดสอบ) */
export function issuedDocDetailFromSheetRows(
  kind: string,
  document: Record<string, string>,
  lineRows: Record<string, string>[],
): IssuedDocDetailPayload {
  const salesDocId = text(document.doc_id) || text(document.sales_doc_id);
  const companyId =
    text(document.company_id) || (salesDocId.includes(":") ? salesDocId.slice(0, salesDocId.indexOf(":")) : "");
  const sorted = [...lineRows].sort((a, b) => {
    const na = Number.parseInt(text(a.line_no), 10);
    const nb = Number.parseInt(text(b.line_no), 10);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return 0;
  });
  return {
    salesDocId,
    companyId,
    kind,
    docNumber: text(document.doc_number),
    docDate: text(document.doc_date),
    includeVat: vatInclusiveFromMode(document.vat_mode),
    billDiscount: exclusiveAmountFromMode(text(document.bill_discount) || "0", document.vat_mode, false),
    paymentTerms: text(document.payment_terms),
    dueDate: text(document.due_date),
    customerReferenceNo: text(document.reference_no),
    statedTotal: text(document.stated_total),
    includedInvoicesJson: text(document.included_invoices_json),
    whtAmount: text(document.wht_amount),
    checkPickupDate: text(document.check_pickup_date),
    billingReceivedDate: text(document.billing_received_date),
    creditTerms: text(document.credit_terms),
    taxInvoiceBookNo: text(document.tax_invoice_book_no),
    issuerBranch: foldBranchNameIntoBranch(text(document.issuer_branch), text(document.issuer_branch_name)),
    issuerBranchCode: text(document.issuer_branch_code),
    counterpartyBranch: foldBranchNameIntoBranch(
      text(document.counterparty_branch),
      text(document.counterparty_branch_name),
    ),
    counterpartyBranchCode: text(document.counterparty_branch_code),
    documentCopyLabel: text(document.document_copy_label),
    signatureDates: [
      text(document.signature_date_1),
      text(document.signature_date_2),
      text(document.signature_date_3),
    ],
    remarks: text(document.remarks),
    projectTitle: text(document.project_title),
    quoteValidityText: text(document.quote_validity_text),
    quoteDepositTerms: text(document.quote_deposit_terms),
    quoteWorkScope: text(document.quote_work_scope),
    counterpartyName: text(document.counterparty_name),
    counterpartyAddress: composeAddress(document, "counterparty_"),
    counterpartyTaxId: text(document.counterparty_tax_id),
    counterpartyPhone: text(document.counterparty_phone),
    counterpartyEmail: text(document.counterparty_email),
    counterpartyContact: text(document.counterparty_contact),
    lines: sorted.map((row, index) => ({
      itemRowId: text(row.item_row_id) || `${salesDocId}:line:${index + 1}`,
      description: text(row.item_name),
      quantity: text(row.original_qty) || "1",
      unit: text(row.original_unit),
      unitPrice: exclusiveAmountFromMode(text(row.printed_unit_price), document.vat_mode, true),
      discount: exclusiveAmountFromMode(text(row.line_discount) || "0", document.vat_mode, false),
      itemKind: text(row.item_kind),
      itemCategory: text(row.item_category),
    })),
  };
}

export function launchFromIssuedDoc(
  source: IssuedDocDetailPayload,
  options?: { docDate?: string; convertTo?: IssuedDocKind },
): PoLaunch {
  const target = options?.convertTo;
  const flags = target ? issuedDocFields(target) : null;
  const quoteTarget = target === "pqt";
  const billingTarget = target === "bn";
  const taxTarget = target === "inv";
  const lines: PoLaunchLine[] = source.lines
    .filter((line) => text(line.description) && Number.parseFloat(text(line.quantity).replace(/,/g, "")) > 0)
    .map((line) => {
      const split = splitPoLineDescription(text(line.description));
      const priced = !flags || flags.linePricing;
      return {
        id: line.itemRowId,
        description: split.primary,
        itemDetail: split.secondary || undefined,
        quantity: line.quantity,
        unit: line.unit,
        unitPrice: priced ? line.unitPrice : "",
        discount: priced ? line.discount || "0" : "0",
        itemKind: target && !taxTarget ? undefined : line.itemKind,
        itemCategory: target && !taxTarget ? undefined : line.itemCategory,
      };
    });
  const billingIncludedInvoices =
    target && !billingTarget ? [] : parseBillingIncludedInvoicesJson(source.includedInvoicesJson);
  if (
    billingTarget &&
    source.kind === "ivi" &&
    source.docNumber.trim() &&
    billingIncludedInvoices.length === 0
  ) {
    billingIncludedInvoices.push({
      docNumber: source.docNumber.trim(),
      docDate: source.docDate.trim() || source.dueDate.trim(),
      amount: source.statedTotal.trim() || "0",
    });
  }

  return {
    lockLines: true,
    lockSeller: true,
    docDate: options?.docDate ?? todayIsoDate(),
    includeVat: flags && !flags.includeVatToggle ? false : source.includeVat,
    billDiscount: !flags || flags.linePricing ? source.billDiscount || "0" : "0",
    paymentTerms: !flags || flags.paymentTerms ? source.paymentTerms : "",
    dueDate: !flags || flags.secondaryDate ? source.dueDate : "",
    customerReferenceNo: !flags || flags.customerReferenceNo ? source.customerReferenceNo : "",
    billingIncludedInvoices,
    whtAmount: !flags || flags.whtAmount ? source.whtAmount : "",
    checkPickupDate: target && !billingTarget ? "" : source.checkPickupDate,
    creditTerms: target && !billingTarget ? "" : source.creditTerms,
    billingReceivedDate: target && !billingTarget ? "" : source.billingReceivedDate,
    taxInvoiceBookNo: target && !taxTarget ? "" : source.taxInvoiceBookNo,
    counterpartyBranch: source.counterpartyBranch,
    issuerBranch: source.issuerBranch,
    issuerBranchCode: source.issuerBranchCode,
    counterpartyBranchCode: source.counterpartyBranchCode,
    documentCopyLabel: !flags || flags.documentCopyLabel ? source.documentCopyLabel : "",
    signatureDates: target ? undefined : source.signatureDates,
    remarks: target ? "" : mergeRemarks(source.kind, source.docNumber, source.remarks),
    projectTitle: target && !quoteTarget ? "" : source.projectTitle,
    quoteValidityText: target && !quoteTarget ? "" : source.quoteValidityText,
    quoteDepositTerms: target && !quoteTarget ? "" : source.quoteDepositTerms,
    quoteWorkScope: target && !quoteTarget ? "" : source.quoteWorkScope,
    sellerName: source.counterpartyName,
    sellerAddress: source.counterpartyAddress,
    sellerTaxId: source.counterpartyTaxId,
    sellerPhone: formatPartyPhoneDisplay(source.counterpartyPhone),
    sellerEmail: source.counterpartyEmail,
    sellerContact: source.counterpartyContact,
    sourceDocId: target ? undefined : source.salesDocId,
    quoteNumber: target ? undefined : source.docNumber,
    companyId: source.companyId || undefined,
    sourceLineIds: lines.map((line) => line.id),
    lines,
  };
}