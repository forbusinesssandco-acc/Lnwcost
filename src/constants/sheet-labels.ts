import { SUPPLIER_LABEL } from "@/constants/supplier-display";
import {
  BANK_HEADERS,
  COMPANY_HEADERS,
  CUSTOMER_HEADERS,
  HISTORY_HEADERS,
  LINE_HEADERS,
  PURCHASE_HEADERS,
  PURCHASE_LINE_HEADERS,
  QUOTE_HEADERS,
  REQUIRED_TABS,
  SALES_DOC_HEADERS,
  SALES_DOC_LINE_HEADERS,
  SUPPLIER_HEADERS,
  TAB_NAMES,
} from "@/constants/sheets";

/** ชื่อแท็บใน Google Sheets คงที่ (snake_case) — อย่าเปลี่ยนโดยไม่มี migration */
export const SHEET_TAB_TITLE = { ...TAB_NAMES } as const;

/** คำอธิบายแท็บในภาษาไทย (แอป / เอกสาร) */
export const TAB_LABEL_TH: Record<string, string> = {
  [TAB_NAMES.companies]: "บริษัทของเรา",
  [TAB_NAMES.suppliers]: "ซัพพลายเออร์",
  [TAB_NAMES.customers]: SUPPLIER_LABEL,
  [TAB_NAMES.quotes]: "ใบเสนอราคาและบิล (นำเข้า)",
  [TAB_NAMES.lines]: "รายการในบิล",
  [TAB_NAMES.history]: "ประวัติราคา",
  [TAB_NAMES.banks]: "บัญชีธนาคาร",
  [TAB_NAMES.salesDocs]: "ใบที่ออกจากแอป (เดิม — ย้ายแล้ว)",
  [TAB_NAMES.salesDocLines]: "รายการในใบที่ออก (เดิม)",
  po_documents: "ใบสั่งซื้อ (ออกจากแอป)",
  po_document_lines: "รายการใบสั่งซื้อ",
  pqt_documents: "ใบเสนอราคา (ออกจากแอป)",
  pqt_document_lines: "รายการใบเสนอราคา",
  inv_documents: "ใบกำกับภาษี (ออกจากแอป)",
  inv_document_lines: "รายการใบกำกับภาษี",
  dn_documents: "ใบส่งสินค้า (ออกจากแอป)",
  dn_document_lines: "รายการใบส่งสินค้า",
  ivi_documents: "ใบแจ้งหนี้ (ออกจากแอป)",
  ivi_document_lines: "รายการใบแจ้งหนี้",
  bn_documents: "ใบวางบิล (ออกจากแอป)",
  bn_document_lines: "รายการใบวางบิล",
  rcpt_documents: "ใบเสร็จรับเงิน",
  rcpt_document_lines: "รายการใบเสร็จรับเงิน",
  [TAB_NAMES.purchases]: "การซื้อ / สั่งซื้อ",
  [TAB_NAMES.purchaseLines]: "รายการในการซื้อ",
};

/** กลุ่มตอนนำเข้าคอลัมน์ */
export type ImportSectionKey = "suppliers" | "quotes_and_bills" | "line_items" | "bank_accounts";

export const IMPORT_SECTION_LABEL_TH: Record<ImportSectionKey, string> = {
  suppliers: TAB_LABEL_TH[TAB_NAMES.suppliers] ?? "ซัพพลายเออร์",
  quotes_and_bills: "หัวใบ (นำเข้า)",
  line_items: TAB_LABEL_TH[TAB_NAMES.lines] ?? "รายการในบิล",
  bank_accounts: TAB_LABEL_TH[TAB_NAMES.banks] ?? "บัญชีธนาคาร",
};

const HEADER_LABEL_TH: Record<string, string> = {
  // รหัส / เมตา
  doc_id: "รหัสเอกสาร (ระบบ)",
  created_by: "ผู้บันทึก (Google)",
  created_at: "สร้างเมื่อ",
  updated_at: "แก้ไขล่าสุด",
  content_hash: "แฮชไฟล์ (ระบบ)",
  source: "แหล่งที่มา",
  // หัวใบนำเข้า
  supplier_id: "รหัสซัพพลายเออร์ (ระบบ)",
  supplier_name: "ชื่อซัพพลายเออร์",
  doc_type: "ประเภท (quote/bill)",
  doc_number: "เลขที่ใบ",
  doc_date: "วันที่เอกสาร",
  currency: "สกุลเงิน",
  vat_mode: "วิธีคิดภาษี",
  bill_discount: "ส่วนลดท้ายบิล",
  subtotal_pre_vat: "รวมก่อนภาษี (คำนวณ)",
  vat_amount: "ภาษีมูลค่าเพิ่ม",
  stated_total: "ยอดตามเอกสาร",
  calculated_total: "ยอดคำนวณ",
  totals_match: "ยอดตรงกัน",
  note: "หมายเหตุ",
  seller_address: `ที่อยู่${SUPPLIER_LABEL} (ตามใบ)`,
  seller_tax_id: `เลขภาษี${SUPPLIER_LABEL} (ตามใบ)`,
  seller_phone: `โทร${SUPPLIER_LABEL}`,
  seller_mobile: `มือถือ${SUPPLIER_LABEL}`,
  seller_email: `อีเมล${SUPPLIER_LABEL}`,
  seller_website: `เว็บไซต์${SUPPLIER_LABEL}`,
  salesperson: "พนักงานขาย",
  customer_name: `ชื่อ${SUPPLIER_LABEL}`,
  customer_address: `ที่อยู่${SUPPLIER_LABEL}`,
  customer_tax_id: `เลขภาษี${SUPPLIER_LABEL}`,
  customer_phone: `โทร${SUPPLIER_LABEL}`,
  customer_email: `อีเมล${SUPPLIER_LABEL}`,
  reference_no: "อ้างอิง",
  included_invoices_json: "ใบแจ้งหนี้ที่รวม (JSON)",
  wht_amount: "หัก ณ ที่จ่าย",
  check_pickup_date: "วันนัดรับเช็ค",
  billing_received_date: "วันที่ผู้รับวางบิลรับเอกสาร",
  credit_terms: "เงื่อนไขเครดิต",
  tax_invoice_book_no: "เล่มที่ใบกำกับภาษี",
  counterparty_branch: "สาขาลูกค้า",
  issuer_branch_code: "รหัสสาขนผู้ขาย",
  counterparty_branch_code: "รหัสสาขนลูกค้า",
  document_copy_label: "ชั้นสำเนาเอกสาร",
  signature_date_1: "วันที่ลายเซ็นช่อง 1",
  signature_date_2: "วันที่ลายเซ็นช่อง 2",
  signature_date_3: "วันที่ลายเซ็นช่อง 3",
  validity_text: "ข้อความยืนราคา",
  due_date: "ครบกำหนด",
  payment_amount: "ยอดชำระ",
  prepared_by: "จัดทำโดย",
  prepared_at: "จัดทำเมื่อ",
  approved_by: "อนุมัติโดย",
  approved_at: "อนุมัติเมื่อ",
  received_by: "รับโดย",
  received_at: "รับเมื่อ",
  // รายการบิล
  item_row_id: "รหัสแถว (ระบบ)",
  line_no: "ลำดับ",
  item_name: "ชื่อสินค้า",
  item_kind: "ชนิด",
  item_category: "ประเภท",
  original_qty: "จำนวน",
  original_unit: "หน่วย",
  free_qty: "ของแถม",
  effective_qty: "จำนวนใช้คิดราคา",
  standard_qty: "จำนวนมาตรฐาน",
  standard_unit: "หน่วยมาตรฐาน",
  line_amount: "มูลค่ารายการ",
  discount_share: "ส่วนลดแบ่ง",
  amount_pre_vat: "ยอดก่อนภาษี",
  effective_unit_price: "ราคาต่อหน่วย (คำนวณ)",
  is_free_gift: "ของแถมทั้งบรรทัด",
  match_key: "คีย์จับคู่ราคา (ระบบ)",
  sku: "รหัสสินค้า",
  spec: "สเปก",
  printed_unit_price: "ราคาต่อหน่วย (บนบิล)",
  line_discount: "ส่วนลดรายการ",
  vat_rate: "อัตราภาษี",
  // ซัพพลายเออร์ / บริษัท
  company_id: "รหัสบริษัท (ระบบ)",
  company_name: "ชื่อบริษัท",
  customer_id: `รหัส${SUPPLIER_LABEL} (ระบบ)`,
  tax_id: "เลขประจำตัวผู้เสียภาษี",
  address: "ที่อยู่",
  ...Object.fromEntries(["", "seller_", "customer_", "counterparty_"].flatMap(prefix =>
    Object.entries({
      address_line1: "เลขที่และอาคาร", address_line2: "หมู่และถนน",
      address_subdistrict: "แขวง/ตำบล", address_district: "เขต/อำเภอ",
      address_province: "จังหวัด", address_postal_code: "รหัสไปรษณีย์",
      address_country_code: "รหัสประเทศ",
    }).map(([key, label]) => [prefix + key, label])
  )),
  phone: "โทร",
  email: "อีเมล",
  website: "รูปแบบเอกสาร",
  doc_number_rules: "รูปแบบเลขที่เอกสาร (JSON)",
  doc_kind: "ชนิดใบ (po/pqt/inv/bn/rcpt)",
  counterparty_id: `รหัส${SUPPLIER_LABEL} (ระบบ)`,
  counterparty_name: `ชื่อ${SUPPLIER_LABEL}`,
  counterparty_role: `บทบาท${SUPPLIER_LABEL}`,
  counterparty_address: `ที่อยู่${SUPPLIER_LABEL}`,
  counterparty_tax_id: `เลขภาษี${SUPPLIER_LABEL}`,
  counterparty_phone: `โทร${SUPPLIER_LABEL}`,
  counterparty_email: `อีเมล${SUPPLIER_LABEL}`,
  counterparty_contact: `ผู้ติดต่อ${SUPPLIER_LABEL}`,
  remarks: "หมายเหตุใบ",
  payment_terms: "เงื่อนไขชำระ",
  project_title: "เรื่องโปรเจกต์",
  quote_validity_text: "ยืนราคา (ต่อใบ)",
  quote_deposit_terms: "มัดจำ (ต่อใบ)",
  quote_work_scope: "ขอบเขตงาน (ต่อใบ)",
  issuer_contact: "ผู้ติดต่อผู้ออก",
  drive_url: "ลิงก์ Drive",
  logo_data_url: "โลโก้บริษัท (data URL)",
  signature_data_url: "ลายเซ็น (data URL)",
  bank_account_number: "เลขบัญชีบริษัท",
  bank_account_name: "ชื่อบัญชีบริษัท",
  prompt_pay_id: "พร้อมเพย์",
  prompt_pay_qr: "รูป QR พร้อมเพย์ (data URL)",
  total: "ยอดรวม (การซื้อ)",
  line_id: "รหัสแถว (การซื้อ)",
  // ประวัติราคา
  history_id: "รหัสประวัติ (ระบบ)",
  recorded_at: "บันทึกเมื่อ",
  // ธนาคาร
  account_row_id: "รหัสบัญชีแถว (ระบบ)",
  bank_name: "ธนาคาร",
  account_type: "ประเภทบัญชี",
  account_number: "เลขบัญชี",
  account_name: "ชื่อบัญชี",
  // การซื้อ
  purchase_id: "รหัสการซื้อ (ระบบ)",
  purchased_at: "ซื้อเมื่อ",
  source_doc_id: "อ้างอิงเอกสารนำเข้า",
  source_doc_number: "เลขที่ใบต้นทาง",
  source_item_row_id: "แถวรายการต้นทาง",
  scope: "ขอบเขตซื้อ",
  po_number: "เลข PO",
  folder_url: "โฟลเดอร์ Drive",
};

export function headerLabelTh(header: string): string {
  return HEADER_LABEL_TH[header] ?? header.replaceAll("_", " ");
}

/** ทุกหัวคอลัมน์ใน schema ต้องมีคำอธิบายไทย */
export const ALL_SCHEMA_HEADERS: readonly string[] = [
  ...COMPANY_HEADERS,
  ...SUPPLIER_HEADERS,
  ...CUSTOMER_HEADERS,
  ...QUOTE_HEADERS,
  ...LINE_HEADERS,
  ...HISTORY_HEADERS,
  ...BANK_HEADERS,
  ...SALES_DOC_HEADERS,
  ...SALES_DOC_LINE_HEADERS,
  ...PURCHASE_HEADERS,
  ...PURCHASE_LINE_HEADERS,
];

export function headersMissingThaiLabel(): string[] {
  const missing: string[] = [];
  for (const header of ALL_SCHEMA_HEADERS) {
    if (!HEADER_LABEL_TH[header]) missing.push(header);
  }
  return [...new Set(missing)];
}

/** ลำดับแท็บตาม `REQUIRED_TABS` (คู่ค้า → นำเข้า → ใบออก → การซื้อ) */
export function requiredTabsInDisplayOrder(): typeof REQUIRED_TABS {
  return [...REQUIRED_TABS];
}