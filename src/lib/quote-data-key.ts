import { normalizeFlexibleDate } from "@/lib/dates";
import { composeAddress } from "@/lib/geo/structured-address";
import type { DraftDocument } from "@/types/procurement";

const QUOTE_FIELDS = [
  "supplier_name",
  "doc_type",
  "doc_number",
  "doc_date",
  "currency",
  "vat_mode",
  "bill_discount",
  "stated_total",
  "subtotal_pre_vat",
  "vat_amount",
  "calculated_total",
  "seller_address",
  "seller_tax_id",
  "seller_phone",
  "seller_mobile",
  "seller_email",
  "seller_website",
  "salesperson",
  "customer_name",
  "customer_address",
  "customer_tax_id",
  "customer_phone",
  "customer_email",
  "reference_no",
  "validity_text",
  "due_date",
  "wht_amount",
  "payment_amount",
  "note",
  "prepared_by",
  "prepared_at",
  "approved_by",
  "approved_at",
  "received_by",
  "received_at",
] as const;

const BANK_FIELDS = ["bank_name", "account_type", "account_number", "account_name"] as const;

const LINE_FIELDS = [
  "line_no",
  "item_name",
  "original_qty",
  "original_unit",
  "free_qty",
  "line_amount",
  "effective_unit_price",
  "amount_pre_vat",
  "sku",
  "spec",
  "printed_unit_price",
  "line_discount",
  "vat_rate",
  "is_free_gift",
] as const;

const DATE_FIELDS = new Set(["doc_date", "due_date", "prepared_at", "approved_at", "received_at"]);

function cell(row: Record<string, string>, field: string): string {
  const value = (row[field] ?? "").trim();
  if (!DATE_FIELDS.has(field) || !value) return value;
  return normalizeFlexibleDate(value) || value;
}

/** Same business fields, including a one-digit change. Ignores ids, file name, and timestamps. */
export function quoteBusinessKey(
  quote: Record<string, string>,
  lines: Record<string, string>[],
  payments: Record<string, string>[] = [],
): string {
  const head = QUOTE_FIELDS.map((field) => {
    if (field === "seller_address") return composeAddress(quote, "seller_") || cell(quote, field);
    if (field === "customer_address") return composeAddress(quote, "customer_") || cell(quote, field);
    return cell(quote, field);
  }).join("\u001f");
  const body = lines
    .map((line) => LINE_FIELDS.map((field) => cell(line, field)).join("\u001f"))
    .join("\u001e");
  const accounts = payments
    .map((payment) => BANK_FIELDS.map((field) => cell(payment, field)).join("\u001f"))
    .join("\u001e");
  return `${head}\u001d${body}\u001d${accounts}`;
}

export function draftHasQuoteData(doc: DraftDocument): boolean {
  if (doc.supplierName.trim() || doc.docNumber.trim()) return true;
  return doc.lines.some((line) => line.name.trim() || (line.amount.trim() !== "" && line.amount.trim() !== "0"));
}

/** มีแถวราคาพอเปิดใบสั่งซื้อ/เอกสารออก — ใช้ตัดว่าอัปโหลดซ้ำควรคงสำเนาแยกหรือเขียนทับ */
export function draftHasIssuableLines(doc: DraftDocument): boolean {
  return doc.lines.some((line) => {
    if (!line.rowId?.trim() || !line.name.trim()) return false;
    const amount = Number.parseFloat((line.amount || "0").replace(/,/g, ""));
    return Number.isFinite(amount) && amount > 0;
  });
}

