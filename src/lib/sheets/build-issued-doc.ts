import { sheetAddressColumns } from "@/lib/geo/structured-address";
import {
  COUNTERPARTY_CUSTOMER,
  COUNTERPARTY_VENDOR,
  CUSTOMER_HEADERS,
  SALES_DOC_HEADERS,
  SALES_DOC_LINE_HEADERS,
  SUPPLIER_HEADERS,
} from "@/constants/sheets";
import { formatDisplayDate } from "@/lib/dates";
import { storedBranchCode } from "@/lib/party-branch";
import { poTotals } from "@/lib/po/money";

export type IssuedDocLineInput = {
  id: string;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discount: string;
  itemKind?: string;
  itemCategory?: string;
};

export type IssuedDocSheetInput = {
  companyId: string;
  kind: "po" | "pqt" | "inv" | "dn" | "ivi" | "bn" | "rcpt";
  docNumber: string;
  docDate: string;
  deliveryDate?: string;
  paymentTerms?: string;
  referenceNo?: string;
  includedInvoicesJson?: string;
  whtAmount?: string;
  checkPickupDate?: string;
  billingReceivedDate?: string;
  creditTerms?: string;
  taxInvoiceBookNo?: string;
  counterpartyBranch?: string;
  issuerBranch?: string;
  issuerBranchName?: string;
  issuerBranchCode?: string;
  counterpartyBranchCode?: string;
  counterpartyBranchName?: string;
  documentCopyLabel?: string;
  signatureDates?: [string, string, string];
  remarks?: string;
  projectTitle?: string;
  quoteValidityText?: string;
  quoteDepositTerms?: string;
  quoteWorkScope?: string;
  /** ส่วนลดท้ายบิล — มาจากใบเสนอหรือเอกสารเดิม */
  billDiscount?: string;
  includeVat: boolean;
  driveUrl?: string;
  partyName: string;
  partyAddress: string;
  partyTaxId: string;
  partyPhone: string;
  partyEmail: string;
  partyContact?: string;
  companyName: string;
  companyAddress: string;
  companyTaxId: string;
  companyPhone: string;
  companyEmail: string;
  buyerName: string;
  lines: IssuedDocLineInput[];
};

export type IssuedSalesDocRecords = {
  document: Record<string, string>;
  lines: Record<string, string>[];
  counterparty: Record<string, string>;
  counterpartyRole: typeof COUNTERPARTY_VENDOR | typeof COUNTERPARTY_CUSTOMER;
};

function filled(headers: readonly string[], values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(headers.map((header) => [header, values[header] ?? ""]));
}

function text(value?: string): string {
  return value?.trim() ?? "";
}

function activeLines(lines: IssuedDocLineInput[]): IssuedDocLineInput[] {
  return lines.filter((line) => text(line.description) && Number.parseFloat(text(line.quantity).replace(/,/g, "")) > 0);
}

export function issuedDocId(companyId: string, docNumber: string): string {
  return `${companyId}:${text(docNumber)}`;
}

/** ใบเปล่าทุกชนิด → แท็บตาม doc_kind + customers/suppliers */
export function buildIssuedSalesDocRecords(
  input: IssuedDocSheetInput,
  meta: { createdBy: string; counterpartyId: string; now: string },
): IssuedSalesDocRecords {
  const salesDocId = issuedDocId(input.companyId, input.docNumber);
  const lines = activeLines(input.lines);
  const totals = poTotals(
    lines.map((line) => ({
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discount: line.discount,
    })),
    text(input.billDiscount) || "0",
    input.includeVat,
  );
  const vatMode = input.includeVat ? "exclusive" : "none";
  const isPo = input.kind === "po";
  const counterpartyRole = isPo ? COUNTERPARTY_VENDOR : COUNTERPARTY_CUSTOMER;

  const document = filled(SALES_DOC_HEADERS, {
    doc_id: salesDocId,
    created_by: meta.createdBy,
    doc_kind: input.kind,
    doc_number: text(input.docNumber),
    doc_date: formatDisplayDate(input.docDate) || text(input.docDate),
    company_id: input.companyId,
    company_name: text(input.companyName),
    counterparty_id: meta.counterpartyId,
    counterparty_name: text(input.partyName),
    counterparty_role: counterpartyRole,
    ...sheetAddressColumns(text(input.partyAddress), "counterparty_"),
    counterparty_tax_id: text(input.partyTaxId),
    counterparty_phone: text(input.partyPhone),
    counterparty_email: text(input.partyEmail),
    counterparty_contact: text(input.partyContact),
    currency: "THB",
    vat_mode: vatMode,
    bill_discount: totals.billDiscount,
    subtotal_pre_vat: totals.subtotal,
    vat_amount: totals.vat,
    stated_total: totals.net,
    remarks: text(input.remarks),
    payment_terms: isPo ? "" : text(input.paymentTerms),
    due_date: formatDisplayDate(text(input.deliveryDate)) || text(input.deliveryDate),
    reference_no: text(input.referenceNo),
    included_invoices_json: text(input.includedInvoicesJson),
    wht_amount: text(input.whtAmount),
    check_pickup_date: formatDisplayDate(text(input.checkPickupDate)) || text(input.checkPickupDate),
    billing_received_date:
      formatDisplayDate(text(input.billingReceivedDate)) || text(input.billingReceivedDate),
    credit_terms: text(input.creditTerms),
    tax_invoice_book_no: text(input.taxInvoiceBookNo),
    counterparty_branch: text(input.counterpartyBranch),
    issuer_branch_code: storedBranchCode(input.issuerBranch, input.issuerBranchCode),
    issuer_branch: text(input.issuerBranch),
    issuer_branch_name: text(input.issuerBranchName),
    counterparty_branch_code: storedBranchCode(input.counterpartyBranch, input.counterpartyBranchCode),
    counterparty_branch_name: text(input.counterpartyBranchName),
    document_copy_label: text(input.documentCopyLabel),
    signature_date_1: text(input.signatureDates?.[0]),
    signature_date_2: text(input.signatureDates?.[1]),
    signature_date_3: text(input.signatureDates?.[2]),
    issuer_contact: text(input.buyerName),
    drive_url: text(input.driveUrl),
    project_title: text(input.projectTitle),
    quote_validity_text: text(input.quoteValidityText),
    quote_deposit_terms: text(input.quoteDepositTerms),
    quote_work_scope: text(input.quoteWorkScope),
    source: `issued_${input.kind}`,
    created_at: meta.now,
    updated_at: meta.now,
  });

  const sheetLines = lines.map((line, index) => {
    const amount = totals.lineAmounts[index] ?? "0";
    const qty = text(line.quantity);
    const unit = text(line.unit);
    const unitPrice = text(line.unitPrice);
    return filled(SALES_DOC_LINE_HEADERS, {
      doc_id: salesDocId,
      item_row_id: line.id,
      line_no: String(index + 1),
      item_name: text(line.description),
      item_kind: text(line.itemKind),
      item_category: text(line.itemCategory),
      original_qty: qty,
      original_unit: unit,
      printed_unit_price: unitPrice,
      line_discount: text(line.discount) || "0",
      line_amount: amount,
      vat_rate: input.includeVat ? "7" : "0",
      match_key: `${normalizeNameKey(line.description)}:${unit}`,
      created_at: meta.now,
    });
  });

  const counterparty = isPo
    ? filled(SUPPLIER_HEADERS, {
        supplier_id: meta.counterpartyId,
        supplier_name: text(input.partyName),
        tax_id: text(input.partyTaxId),
        branch: text(input.counterpartyBranch),
        branch_code: storedBranchCode(input.counterpartyBranch, input.counterpartyBranchCode),
        branch_name: text(input.counterpartyBranchName),
        note: "",
        created_at: meta.now,
        ...sheetAddressColumns(text(input.partyAddress)),
        phone: text(input.partyPhone),
        email: text(input.partyEmail),
        website: "",
      })
    : filled(CUSTOMER_HEADERS, {
        customer_id: meta.counterpartyId,
        customer_name: text(input.partyName),
        tax_id: text(input.partyTaxId),
        branch: text(input.counterpartyBranch),
        branch_code: storedBranchCode(input.counterpartyBranch, input.counterpartyBranchCode),
        branch_name: text(input.counterpartyBranchName),
        note: "",
        created_at: meta.now,
        ...sheetAddressColumns(text(input.partyAddress)),
        phone: text(input.partyPhone),
        email: text(input.partyEmail),
        website: "",
      });

  return { document, lines: sheetLines, counterparty, counterpartyRole };
}

function normalizeNameKey(name: string): string {
  return text(name).toLowerCase().replace(/\s+/g, " ");
}