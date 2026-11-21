import {
  HISTORY_HEADERS,
  LINE_HEADERS,
  QUOTE_HEADERS,
  SUPPLIER_HEADERS,
} from "@/constants/sheets";
import type { PricingResult } from "@/lib/pricing-engine";
import type { DraftDocument } from "@/types/procurement";

export interface SyncMeta {
  createdBy: string;
  supplierId: string;
  now: string;
}

export interface SyncRecords {
  quote: Record<string, string>;
  lines: Record<string, string>[];
  supplier: Record<string, string>;
  history: Record<string, string>[];
}

export function cellsFor(headers: readonly string[], values: Record<string, string>): string[] {
  return headers.map((header) => values[header] ?? "");
}

export function mergeExistingRow(
  existing: Record<string, string> | null,
  next: Record<string, string>,
): Record<string, string> {
  if (!existing?.created_at) return next;
  return { ...next, created_at: existing.created_at };
}

function filled(headers: readonly string[], values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(headers.map((header) => [header, values[header] ?? ""]));
}

export function buildSyncRecords(doc: DraftDocument, pricing: PricingResult, meta: SyncMeta): SyncRecords {
  const quote = filled(QUOTE_HEADERS, {
    doc_id: doc.docId,
    created_by: meta.createdBy,
    supplier_id: meta.supplierId,
    supplier_name: doc.supplierName,
    doc_type: doc.docType,
    doc_number: doc.docNumber,
    doc_date: doc.docDate,
    currency: doc.currency,
    vat_mode: doc.vatMode,
    bill_discount: pricing.discountPreVat,
    subtotal_pre_vat: pricing.subtotalPreVat,
    vat_amount: pricing.vatAmount,
    stated_total: pricing.statedTotal,
    calculated_total: pricing.calculatedTotal,
    totals_match: pricing.matches ? "TRUE" : "FALSE",
    source: doc.source,
    content_hash: doc.contentHash,
    note: doc.note,
    created_at: meta.now,
    updated_at: meta.now,
  });

  const lines = pricing.lines.map((line, index) =>
    filled(LINE_HEADERS, {
      doc_id: doc.docId,
      item_row_id: line.rowId,
      line_no: String(index + 1),
      item_name: line.name,
      supplier_id: meta.supplierId,
      original_qty: line.originalQuantity,
      original_unit: line.originalUnit,
      free_qty: line.freeQuantity,
      effective_qty: line.effectiveQuantity,
      standard_qty: line.standardQuantity,
      standard_unit: line.standardUnit,
      line_amount: line.lineAmount,
      discount_share: line.discountShare,
      amount_pre_vat: line.netPreVat,
      effective_unit_price: line.effectiveUnitPrice,
      is_free_gift: line.isGiftOnly ? "TRUE" : "FALSE",
      match_key: line.matchKey,
      created_at: meta.now,
    }),
  );

  const history = lines.map((line) =>
    filled(HISTORY_HEADERS, {
      history_id: `${doc.docId}:${line.item_row_id}`,
      doc_id: doc.docId,
      item_row_id: line.item_row_id ?? "",
      supplier_id: meta.supplierId,
      supplier_name: doc.supplierName,
      item_name: line.item_name ?? "",
      match_key: line.match_key ?? "",
      standard_unit: line.standard_unit ?? "",
      effective_unit_price: line.effective_unit_price ?? "",
      recorded_at: meta.now,
    }),
  );

  const supplier = filled(SUPPLIER_HEADERS, {
    supplier_id: meta.supplierId,
    supplier_name: doc.supplierName,
    tax_id: "",
    note: "",
    created_at: meta.now,
  });

  return { quote, lines, supplier, history };
}
