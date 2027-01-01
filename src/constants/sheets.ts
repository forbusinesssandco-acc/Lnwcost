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
  goodsWatch: "goods_watch",
  poReceipts: "po_receipts",
  workChecklist: "work_checklist",
  workEvents: "work_events",
  workStatuses: "work_statuses",
  contacts: "contacts",
} as const;

export const GOODS_WATCH_HEADERS = [
  "watch_id",
  "title",
  "supplier_name",
  "po_record_id",
  "follow_up_date",
  "created_by",
  "source",
  "created_at",
  "status_id",
  "project_title",
  "doc_kind",
  "doc_id",
  "doc_number",
  "drive_file_id",
  "doc_missing",
  "detail",
] as const;

export const WORK_CHECKLIST_HEADERS = [
  "item_id",
  "watch_id",
  "title",
  "due_date",
  "done",
  "sort",
  "created_at",
] as const;

export const WORK_EVENT_HEADERS = [
  "event_id",
  "watch_id",
  "event_date",
  "note",
  "created_by",
  "created_at",
] as const;

export const WORK_STATUS_HEADERS = [
  "status_id",
  "label",
  "is_done",
  "sort",
  "card_tone",
] as const;

/** ประวัติรับของ/ค่าขนส่งจาก PO — เพิ่มแถวใหม่ทุกครั้ง ไม่เขียนทับประวัติเดิม */
export const PO_RECEIPT_HEADERS = [
  "receipt_id",
  "po_record_id",
  "item_row_id",
  "item_name",
  "receipt_type",
  "quantity",
  "unit",
  "received_date",
  "received_by",
  "received_by_sub",
  "created_at",
] as const;

export const ADDRESS_HEADERS = [
  "address_line1", "address_line2", "address_subdistrict", "address_district",
  "address_province", "address_postal_code", "address_country_code",
] as const;

export const QUOTE_HEADERS = [
  "doc_id",
  "doc_type",
  "doc_number",
  "doc_date",
  "currency",
  "reference_no",
  "validity_text",
  "due_date",
  "supplier_id",
  "supplier_name",
  "seller_branch",
  "seller_branch_code",
  "seller_branch_extra",
  "seller_tax_id",
  "seller_phone",
  "seller_mobile",
  "seller_email",
  "seller_website",
  "salesperson",
  ...ADDRESS_HEADERS.map((key) => `seller_${key}` as const),
  "customer_name",
  "customer_branch",
  "customer_branch_code",
  "customer_tax_id",
  "customer_phone",
  "customer_email",
  ...ADDRESS_HEADERS.map((key) => `customer_${key}` as const),
  "vat_mode",
  "bill_discount",
  "subtotal_pre_vat",
  "vat_amount",
  "stated_total",
  "calculated_total",
  "totals_match",
  "wht_amount",
  "payment_amount",
  "prepared_by",
  "prepared_at",
  "approved_by",
  "approved_at",
  "received_by",
  "received_at",
  "note",
  "created_by",
  "source",
  "content_hash",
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
  "standard_qty",
  "standard_unit",
  "effective_qty",
  "free_qty",
  "printed_unit_price",
  "effective_unit_price",
  "line_discount",
  "line_amount",
  "discount_share",
  "amount_pre_vat",
  "vat_rate",
  "is_free_gift",
  "match_key",
  "created_at",
] as const;

export const SUPPLIER_HEADERS = [
  "supplier_id",
  "supplier_name",
  "tax_id",
  "branch",
  "branch_code",
  ...ADDRESS_HEADERS,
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
  "branch",
  "branch_code",
  ...ADDRESS_HEADERS,
  "phone",
  "email",
  "website",
  "note",
  "created_at",
] as const;

export const CONTACT_HEADERS = [
  "contact_id",
  "party_kind",
  "party_id",
  "contact_name",
  "created_at",
] as const;

/** หัวใบเอกสารเปล่า (แยกแท็บตาม doc_kind) — คีย์ตรง quotes_and_bills / line_items */
export const SALES_DOC_HEADERS = [
  "doc_id",
  "doc_kind",
  "doc_number",
  "doc_date",
  "currency",
  "company_id",
  "company_name",
  "issuer_branch_code",
  "issuer_branch",
  "issuer_contact",
  "counterparty_role",
  "counterparty_id",
  "counterparty_name",
  "counterparty_tax_id",
  "counterparty_phone",
  "counterparty_email",
  "counterparty_contact",
  "counterparty_branch",
  "counterparty_branch_code",
  ...ADDRESS_HEADERS.map((key) => `counterparty_${key}` as const),
  "reference_no",
  "payment_terms",
  "due_date",
  "credit_terms",
  "vat_mode",
  "bill_discount",
  "subtotal_pre_vat",
  "vat_amount",
  "stated_total",
  "wht_amount",
  "included_invoices_json",
  "check_pickup_date",
  "billing_received_date",
  "tax_invoice_book_no",
  "document_copy_label",
  "signature_date_1",
  "signature_date_2",
  "signature_date_3",
  "project_title",
  "quote_validity_text",
  "quote_deposit_terms",
  "quote_work_scope",
  "remarks",
  "drive_url",
  "created_by",
  "source",
  "created_at",
  "updated_at",
] as const;

export const SALES_DOC_LINE_HEADERS = [
  "doc_id",
  "item_row_id",
  "line_no",
  "item_name",
  "item_kind",
  "item_category",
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
  "branch",
  "branch_code",
  ...ADDRESS_HEADERS,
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
  "prompt_pay_qr",
  "quote_validity_text",
  "quote_deposit_terms",
  "quote_work_scope",
  "logo_data_url",
  "signature_data_url",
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
  "supplier_branch",
  "supplier_branch_code",
  "item_name",
  "sku",
  "match_key",
  "standard_unit",
  "effective_unit_price",
  "recorded_at",
] as const;

export const PURCHASE_HEADERS = [
  "purchase_id",
  "purchased_at",
  "source_doc_id",
  "source_doc_number",
  "supplier_id",
  "supplier_name",
  "supplier_branch",
  "supplier_branch_code",
  "currency",
  "total",
  "scope",
  "po_number",
  "folder_url",
  "note",
  "created_by",
  "created_at",
] as const;

export const PURCHASE_LINE_HEADERS = [
  "purchase_id",
  "line_id",
  "source_doc_id",
  "source_item_row_id",
  "item_name",
  "sku",
  "spec",
  "original_qty",
  "original_unit",
  "effective_unit_price",
  "line_amount",
  "match_key",
  "created_at",
] as const;

export const PURCHASE_SCOPE_WHOLE = "whole_doc";
export const PURCHASE_SCOPE_LINES = "selected_lines";

/** ชนิดเอกสารเปล่าที่หน้าหลัก — แท็บชีตแยกตามประเภท */
export const ISSUED_DOC_KINDS = ["po", "pqt", "inv", "dn", "ivi", "bn", "rcpt"] as const;
export type IssuedDocKind = (typeof ISSUED_DOC_KINDS)[number];

/** Drafts per /api/sheets/sync call. One call writes the whole chunk in a single Sheets batch. */
export const SHEETS_SYNC_CHUNK = 20;

/** ลำดับแท็บ: คู่ค้า/บริษัท → นำเข้า → ใบออก (แยกตามชนิด) → การซื้อ */
export const REQUIRED_TABS = [
  { title: TAB_NAMES.companies, headers: COMPANY_HEADERS },
  { title: TAB_NAMES.suppliers, headers: SUPPLIER_HEADERS },
  { title: TAB_NAMES.customers, headers: CUSTOMER_HEADERS },
  { title: TAB_NAMES.contacts, headers: CONTACT_HEADERS },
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
  { title: "dn_documents", headers: SALES_DOC_HEADERS },
  { title: "dn_document_lines", headers: SALES_DOC_LINE_HEADERS },
  { title: "ivi_documents", headers: SALES_DOC_HEADERS },
  { title: "ivi_document_lines", headers: SALES_DOC_LINE_HEADERS },
  { title: "bn_documents", headers: SALES_DOC_HEADERS },
  { title: "bn_document_lines", headers: SALES_DOC_LINE_HEADERS },
  { title: "rcpt_documents", headers: SALES_DOC_HEADERS },
  { title: "rcpt_document_lines", headers: SALES_DOC_LINE_HEADERS },
  { title: TAB_NAMES.purchases, headers: PURCHASE_HEADERS },
  { title: TAB_NAMES.purchaseLines, headers: PURCHASE_LINE_HEADERS },
  { title: TAB_NAMES.goodsWatch, headers: GOODS_WATCH_HEADERS },
  { title: TAB_NAMES.poReceipts, headers: PO_RECEIPT_HEADERS },
  { title: TAB_NAMES.workChecklist, headers: WORK_CHECKLIST_HEADERS },
  { title: TAB_NAMES.workEvents, headers: WORK_EVENT_HEADERS },
  { title: TAB_NAMES.workStatuses, headers: WORK_STATUS_HEADERS },
] as const;

export function schemaHeadersForTab(title: string): readonly string[] | undefined {
  return REQUIRED_TABS.find((tab) => tab.title === title)?.headers;
}
