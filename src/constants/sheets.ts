export const TAB_NAMES = {
  quotes: "quotes_and_bills",
  lines: "line_items",
  suppliers: "suppliers",
  customers: "customers",
  companies: "companies",
  salesDocs: "sales_documents",
  salesDocLines: "sales_document_lines",
  history: "price_history",
  banks: "bank_accounts",
  purchases: "purchases",
  purchaseLines: "purchase_lines",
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
  "reference_no",
  "validity_text",
  "due_date",
  "vat_mode",
  "bill_discount",
  "subtotal_pre_vat",
  "vat_amount",
  "stated_total",
  "calculated_total",
  "totals_match",
  "wht_amount",
  "payment_amount",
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
  "prepared_by",
  "prepared_at",
  "approved_by",
  "approved_at",
  "received_by",
  "received_at",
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
  "sku",
  "spec",
  "supplier_id",
  "original_qty",
  "original_unit",
  "free_qty",
  "effective_qty",
  "standard_qty",
  "standard_unit",
  "printed_unit_price",
  "line_discount",
  "line_amount",
  "discount_share",
  "amount_pre_vat",
  "effective_unit_price",
  "vat_rate",
  "is_free_gift",
  "match_key",
  "created_at",
] as const;

export const SUPPLIER_HEADERS = [
  "supplier_id",
  "supplier_name",
  "tax_id",
  "address",
  "phone",
  "email",
  "website",
  "note",
  "created_at",
] as const;

/** ลูกค้าจากใบเสนอราคาที่ออกเอง (PQT) — โครงเทียบ suppliers */
export const CUSTOMER_HEADERS = [
  "customer_id",
  "customer_name",
  "tax_id",
  "address",
  "phone",
  "email",
  "website",
  "note",
  "created_at",
] as const;

/** หัวใบเอกสารเปล่า (แยกแท็บตาม doc_kind) — คีย์ตรง quotes_and_bills / line_items */
export const SALES_DOC_HEADERS = [
  "doc_id",
  "created_by",
  "doc_kind",
  "doc_number",
  "doc_date",
  "currency",
  "company_id",
  "company_name",
  "counterparty_role",
  "counterparty_id",
  "counterparty_name",
  "counterparty_address",
  "counterparty_tax_id",
  "counterparty_phone",
  "counterparty_email",
  "counterparty_contact",
  "vat_mode",
  "bill_discount",
  "subtotal_pre_vat",
  "vat_amount",
  "stated_total",
  "payment_terms",
  "due_date",
  "remarks",
  "issuer_contact",
  "drive_url",
  "project_title",
  "quote_validity_text",
  "quote_deposit_terms",
  "quote_work_scope",
  "source",
  "created_at",
  "updated_at",
] as const;

export const SALES_DOC_LINE_HEADERS = [
  "doc_id",
  "item_row_id",
  "line_no",
  "item_name",
  "original_qty",
  "original_unit",
  "printed_unit_price",
  "line_discount",
  "line_amount",
  "vat_rate",
  "match_key",
  "created_at",
] as const;

export const COUNTERPARTY_VENDOR = "vendor";
export const COUNTERPARTY_CUSTOMER = "customer";

/** คอลัมน์เทียบเท่า suppliers — บริษัทผู้ใช้จากการตั้งค่า */
export const COMPANY_HEADERS = [
  "company_id",
  "company_name",
  "tax_id",
  "address",
  "phone",
  "email",
  "website",
  "note",
  "doc_number_rules",
  "payment_terms",
  "bank_name",
  "bank_account_number",
  "bank_account_name",
  "prompt_pay_id",
  "quote_validity_text",
  "quote_deposit_terms",
  "quote_work_scope",
  "prompt_pay_qr",
  "created_at",
] as const;

export const BANK_HEADERS = [
  "doc_id",
  "account_row_id",
  "bank_name",
  "account_type",
  "account_number",
  "account_name",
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
  "sku",
] as const;

export const PURCHASE_HEADERS = [
  "purchase_id",
  "created_by",
  "purchased_at",
  "source_doc_id",
  "source_doc_number",
  "supplier_id",
  "supplier_name",
  "currency",
  "total",
  "scope",
  "po_number",
  "folder_url",
  "note",
  "created_at",
] as const;

export const PURCHASE_LINE_HEADERS = [
  "purchase_id",
  "line_id",
  "source_doc_id",
  "source_item_row_id",
  "item_name",
  "original_qty",
  "original_unit",
  "effective_unit_price",
  "line_amount",
  "match_key",
  "sku",
  "spec",
  "created_at",
] as const;

export const PURCHASE_SCOPE_WHOLE = "whole_doc";
export const PURCHASE_SCOPE_LINES = "selected_lines";

/** ชนิดเอกสารเปล่าที่หน้าหลัก — แท็บชีตแยกตามประเภท */
export const ISSUED_DOC_KINDS = ["po", "pqt", "inv", "bn", "rcpt"] as const;
export type IssuedDocKind = (typeof ISSUED_DOC_KINDS)[number];

/** Drafts per /api/sheets/sync call. One call writes the whole chunk in a single Sheets batch. */
export const SHEETS_SYNC_CHUNK = 20;

/** ลำดับแท็บ: คู่ค้า/บริษัท → นำเข้า → ใบออก (แยกตามชนิด) → การซื้อ */
export const REQUIRED_TABS = [
  { title: TAB_NAMES.companies, headers: COMPANY_HEADERS },
  { title: TAB_NAMES.suppliers, headers: SUPPLIER_HEADERS },
  { title: TAB_NAMES.customers, headers: CUSTOMER_HEADERS },
  { title: TAB_NAMES.quotes, headers: QUOTE_HEADERS },
  { title: TAB_NAMES.lines, headers: LINE_HEADERS },
  { title: TAB_NAMES.history, headers: HISTORY_HEADERS },
  { title: TAB_NAMES.banks, headers: BANK_HEADERS },
  { title: "po_documents", headers: SALES_DOC_HEADERS },
  { title: "po_document_lines", headers: SALES_DOC_LINE_HEADERS },
  { title: "pqt_documents", headers: SALES_DOC_HEADERS },
  { title: "pqt_document_lines", headers: SALES_DOC_LINE_HEADERS },
  { title: "inv_documents", headers: SALES_DOC_HEADERS },
  { title: "inv_document_lines", headers: SALES_DOC_LINE_HEADERS },
  { title: "bn_documents", headers: SALES_DOC_HEADERS },
  { title: "bn_document_lines", headers: SALES_DOC_LINE_HEADERS },
  { title: "rcpt_documents", headers: SALES_DOC_HEADERS },
  { title: "rcpt_document_lines", headers: SALES_DOC_LINE_HEADERS },
  { title: TAB_NAMES.purchases, headers: PURCHASE_HEADERS },
  { title: TAB_NAMES.purchaseLines, headers: PURCHASE_LINE_HEADERS },
] as const;
