import { todayIsoDate } from "@/lib/dates";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";
import type { PoLaunch, PoLaunchLine } from "@/lib/po/types";

export type IssuedDocDetailPayload = {
  salesDocId: string;
  kind: string;
  docNumber: string;
  includeVat: boolean;
  billDiscount: string;
  paymentTerms: string;
  dueDate: string;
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

function vatInclusiveFromMode(vatMode: string | undefined): boolean {
  return text(vatMode) !== "none";
}

/** แถวชีต → payload สำหรับ client (ใช้ทั้ง API และทดสอบ) */
export function issuedDocDetailFromSheetRows(
  kind: string,
  document: Record<string, string>,
  lineRows: Record<string, string>[],
): IssuedDocDetailPayload {
  const salesDocId = text(document.doc_id) || text(document.sales_doc_id);
  const sorted = [...lineRows].sort((a, b) => {
    const na = Number.parseInt(text(a.line_no), 10);
    const nb = Number.parseInt(text(b.line_no), 10);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return 0;
  });
  return {
    salesDocId,
    kind,
    docNumber: text(document.doc_number),
    includeVat: vatInclusiveFromMode(document.vat_mode),
    billDiscount: text(document.bill_discount) || "0",
    paymentTerms: text(document.payment_terms),
    dueDate: text(document.due_date),
    remarks: text(document.remarks),
    projectTitle: text(document.project_title),
    quoteValidityText: text(document.quote_validity_text),
    quoteDepositTerms: text(document.quote_deposit_terms),
    quoteWorkScope: text(document.quote_work_scope),
    counterpartyName: text(document.counterparty_name),
    counterpartyAddress: text(document.counterparty_address),
    counterpartyTaxId: text(document.counterparty_tax_id),
    counterpartyPhone: text(document.counterparty_phone),
    counterpartyEmail: text(document.counterparty_email),
    counterpartyContact: text(document.counterparty_contact),
    lines: sorted.map((row, index) => ({
      itemRowId: text(row.item_row_id) || `${salesDocId}:line:${index + 1}`,
      description: text(row.item_name),
      quantity: text(row.original_qty) || "1",
      unit: text(row.original_unit),
      unitPrice: text(row.printed_unit_price),
      discount: text(row.line_discount) || "0",
    })),
  };
}

export function launchFromIssuedDoc(
  source: IssuedDocDetailPayload,
  options?: { docDate?: string },
): PoLaunch {
  const lines: PoLaunchLine[] = source.lines
    .filter((line) => text(line.description) && Number.parseFloat(text(line.quantity).replace(/,/g, "")) > 0)
    .map((line) => ({
      id: line.itemRowId,
      description: line.description,
      quantity: line.quantity,
      unit: line.unit,
      unitPrice: line.unitPrice,
      discount: line.discount || "0",
    }));
  return {
    lockLines: true,
    lockSeller: true,
    docDate: options?.docDate ?? todayIsoDate(),
    includeVat: source.includeVat,
    billDiscount: source.billDiscount || "0",
    paymentTerms: source.paymentTerms,
    dueDate: source.dueDate,
    remarks: mergeRemarks(source.kind, source.docNumber, source.remarks),
    projectTitle: source.projectTitle,
    quoteValidityText: source.quoteValidityText,
    quoteDepositTerms: source.quoteDepositTerms,
    quoteWorkScope: source.quoteWorkScope,
    sellerName: source.counterpartyName,
    sellerAddress: source.counterpartyAddress,
    sellerTaxId: source.counterpartyTaxId,
    sellerPhone: source.counterpartyPhone,
    sellerEmail: source.counterpartyEmail,
    sellerContact: source.counterpartyContact,
    sourceDocId: source.salesDocId,
    quoteNumber: source.docNumber,
    sourceLineIds: lines.map((line) => line.id),
    lines,
  };
}