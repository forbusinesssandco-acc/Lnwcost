import { composeAddress, sheetAddressColumns } from "@/lib/geo/structured-address";
import { createHash } from "node:crypto";
import { BANK_HEADERS, HISTORY_HEADERS, LINE_HEADERS, QUOTE_HEADERS, SUPPLIER_HEADERS } from "@/constants/sheets";
import type { MapSection } from "@/lib/import/column-map";
import { quoteBusinessKey } from "@/lib/quote-data-key";
import type { SyncRecords } from "@/lib/sheets/rows";

export type MappedCell = { field: string; section: MapSection; value: string };

function filled(headers: readonly string[], values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(headers.map((header) => [header, values[header] ?? ""]));
}

function text(value?: string): string {
  return (value ?? "").trim();
}

function rowKey(values: Record<string, string>): string {
  const doc = text(values.doc_number);
  if (doc) return `doc:${doc}`;
  const supplier = text(values.supplier_name);
  const date = text(values.doc_date);
  if (supplier || date) return `sup:${supplier}|${date}`;
  return `row:${createHash("sha1").update(JSON.stringify(values)).digest("hex").slice(0, 12)}`;
}

/**
 * Zip mapped column values into field maps.
 * When `aligned` is true, each row cell order matches `mapping` (Sheets chunk reads).
 * Otherwise cells use `sourceIndex` into the full source row (xlsx / table parses).
 */
export function rowsToFieldMaps(
  rows: string[][],
  mapping: { field: string; sourceIndex: number; section: MapSection }[],
  aligned = false,
): Record<string, string>[] {
  return rows.map((row) => {
    const out: Record<string, string> = {};
    mapping.forEach((item, index) => {
      const value = String((aligned ? row[index] : row[item.sourceIndex]) ?? "").trim();
      out[item.field] = item.field === "address_line1" || item.field === "address_line2"
        ? [out[item.field], value].filter(Boolean).join(" ")
        : value;
    });
    return out;
  });
}

/**
 * Build SyncRecords from flat mapped rows.
 * Rows that share doc_number (or supplier+date) merge into one document with multiple lines.
 */
export function assembleSyncRecords(
  fieldRows: Record<string, string>[],
  meta: { createdBy: string; now: string; source: string },
): SyncRecords[] {
  const buckets = new Map<string, Record<string, string>[]>();
  for (const row of fieldRows) {
    if (!text(row.supplier_name) && !text(row.doc_number) && !text(row.item_name)) continue;
    const key = rowKey(row);
    const list = buckets.get(key) ?? [];
    list.push(row);
    buckets.set(key, list);
  }

  const documents: SyncRecords[] = [];
  for (const [, group] of buckets) {
    const head = group[0]!;
    const supplierName = text(head.supplier_name) || group.map((row) => text(row.supplier_name)).find(Boolean) || "";
    const docNumber = text(head.doc_number) || group.map((row) => text(row.doc_number)).find(Boolean) || "";
    const docId = createHash("sha256")
      .update(`${meta.source}|${supplierName}|${docNumber}|${text(head.doc_date)}|${group.length}`)
      .digest("hex")
      .slice(0, 24);
    const supplierId = createHash("sha256").update(supplierName || docId).digest("hex").slice(0, 16);

    const parts = Object.entries(head).filter(([key, value]) => key.startsWith("address_") && text(value));
    const address = text(head.address) || text(head.seller_address) || composeAddress(head);
    const sellerAddress = text(head.seller_address) || address;
    const quote = filled(QUOTE_HEADERS, {
      ...head,
      doc_id: docId,
      created_by: meta.createdBy,
      supplier_id: supplierId,
      supplier_name: supplierName,
      doc_number: docNumber,
      doc_type: text(head.doc_type) === "quote" ? "quote" : text(head.doc_type) === "bill" ? "bill" : "bill",
      currency: text(head.currency) || "THB",
      vat_mode: text(head.vat_mode) || "exclusive",
      bill_discount: text(head.bill_discount) || "0",
      stated_total: text(head.stated_total) || "0",
      source: meta.source,
      content_hash: createHash("sha1").update(JSON.stringify(group)).digest("hex").slice(0, 16),
      created_at: meta.now,
      updated_at: meta.now,
      seller_tax_id: text(head.seller_tax_id) || text(head.tax_id),
      ...sheetAddressColumns(sellerAddress, "seller_"),
      ...sheetAddressColumns(text(head.customer_address), "customer_"),
      ...Object.fromEntries(parts.map(([key, value]) => [`seller_${key}`, value])),
      seller_phone: text(head.seller_phone) || text(head.phone),
      seller_email: text(head.seller_email) || text(head.email),
      seller_website: text(head.seller_website) || text(head.website),
    });

    const lines = group
      .filter((row) => text(row.item_name) || text(row.line_amount) || text(row.original_qty))
      .map((row, index) =>
        filled(LINE_HEADERS, {
          ...row,
          doc_id: docId,
          item_row_id: `${docId}-L${index + 1}`,
          line_no: text(row.line_no) || String(index + 1),
          item_name: text(row.item_name),
          supplier_id: supplierId,
          original_qty: text(row.original_qty) || "0",
          original_unit: text(row.original_unit) || "หน่วย",
          free_qty: text(row.free_qty) || "0",
          line_amount: text(row.line_amount) || text(row.printed_unit_price) || "0",
          is_free_gift: "FALSE",
          match_key: text(row.item_name).toLowerCase(),
          created_at: meta.now,
        }),
      );

    const payments = group
      .filter((row) => text(row.account_number) || text(row.bank_name))
      .map((row, index) =>
        filled(BANK_HEADERS, {
          doc_id: docId,
          account_row_id: `${docId}-B${index + 1}`,
          bank_name: text(row.bank_name),
          account_type: text(row.account_type),
          account_number: text(row.account_number),
          account_name: text(row.account_name) || supplierName,
          created_at: meta.now,
        }),
      );

    const history = lines.map((line) =>
      filled(HISTORY_HEADERS, {
        history_id: `${docId}:${line.item_row_id}`,
        doc_id: docId,
        item_row_id: line.item_row_id ?? "",
        supplier_id: supplierId,
        supplier_name: supplierName,
        item_name: line.item_name ?? "",
        match_key: line.match_key ?? "",
        standard_unit: line.original_unit ?? "",
        effective_unit_price: line.printed_unit_price || line.line_amount || "",
        recorded_at: meta.now,
        sku: line.sku ?? "",
      }),
    );

    const supplier = filled(SUPPLIER_HEADERS, {
      supplier_id: supplierId,
      supplier_name: supplierName,
      tax_id: text(head.tax_id) || text(head.seller_tax_id),
      note: text(head.note),
      created_at: meta.now,
      ...sheetAddressColumns(address),
      ...Object.fromEntries(parts),
      phone: text(head.phone) || text(head.seller_phone),
      email: text(head.email) || text(head.seller_email),
      website: text(head.website) || text(head.seller_website),
    });

    if (!supplierName && !docNumber && lines.length === 0) continue;

    documents.push({ quote, lines, supplier, history, payments });
  }
  return documents;
}

export function syncRecordsFingerprint(records: SyncRecords): string {
  return quoteBusinessKey(records.quote, records.lines, records.payments);
}
