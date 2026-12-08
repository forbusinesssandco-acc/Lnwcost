import {
  COUNTERPARTY_CUSTOMER,
  COUNTERPARTY_VENDOR,
  CUSTOMER_HEADERS,
  SALES_DOC_HEADERS,
  SALES_DOC_LINE_HEADERS,
  SUPPLIER_HEADERS,
} from "@/constants/sheets";
import { formatDisplayDate } from "@/lib/dates";
import { poTotals } from "@/lib/po/money";

export type IssuedDocLineInput = {
  id: string;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discount: string;
};

export type IssuedDocSheetInput = {
  companyId: string;
  kind: "po" | "pqt" | "inv" | "bn" | "rcpt";
  docNumber: string;
  docDate: string;
  deliveryDate?: string;
  paymentTerms?: string;
  remarks?: string;
  projectTitle?: string;
  quoteValidityText?: string;
  quoteDepositTerms?: string;
  quoteWorkScope?: string;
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
    "0",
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
    counterparty_address: text(input.partyAddress),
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
        note: "",
        created_at: meta.now,
        address: text(input.partyAddress),
        phone: text(input.partyPhone),
        email: text(input.partyEmail),
        website: "",
      })
    : filled(CUSTOMER_HEADERS, {
        customer_id: meta.counterpartyId,
        customer_name: text(input.partyName),
        tax_id: text(input.partyTaxId),
        note: "",
        created_at: meta.now,
        address: text(input.partyAddress),
        phone: text(input.partyPhone),
        email: text(input.partyEmail),
        website: "",
      });

  return { document, lines: sheetLines, counterparty, counterpartyRole };
}

function normalizeNameKey(name: string): string {
  return text(name).toLowerCase().replace(/\s+/g, " ");
}