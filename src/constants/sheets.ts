export const TAB_NAMES = {
  quotes: "quotes_and_bills",
  lines: "line_items",
  suppliers: "suppliers",
  history: "price_history",
} as const;

export const QUOTE_HEADERS = [
  "doc_id",
  "created_by",
  "supplier_id",
  "supplier_name",
  "doc_type",
  "doc_number",
  "doc_date",
  "currency",
  "vat_mode",
  "bill_discount",
  "subtotal_pre_vat",
  "vat_amount",
  "stated_total",
  "calculated_total",
  "totals_match",
  "source",
  "content_hash",
  "note",
  "created_at",
  "updated_at",
] as const;

export const LINE_HEADERS = [
  "doc_id",
  "item_row_id",
  "line_no",
  "item_name",
  "supplier_id",
  "original_qty",
  "original_unit",
  "free_qty",
  "effective_qty",
  "standard_qty",
  "standard_unit",
  "line_amount",
  "discount_share",
  "amount_pre_vat",
  "effective_unit_price",
  "is_free_gift",
  "match_key",
  "created_at",
] as const;

export const SUPPLIER_HEADERS = [
  "supplier_id",
  "supplier_name",
  "tax_id",
  "note",
  "created_at",
] as const;

export const HISTORY_HEADERS = [
  "history_id",
  "doc_id",
  "item_row_id",
  "supplier_id",
  "supplier_name",
  "item_name",
  "match_key",
  "standard_unit",
  "effective_unit_price",
  "recorded_at",
] as const;

export const REQUIRED_TABS = [
  { title: TAB_NAMES.quotes, headers: QUOTE_HEADERS },
  { title: TAB_NAMES.lines, headers: LINE_HEADERS },
  { title: TAB_NAMES.suppliers, headers: SUPPLIER_HEADERS },
  { title: TAB_NAMES.history, headers: HISTORY_HEADERS },
] as const;
