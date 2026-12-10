import { SUPPLIER_LABEL } from "@/constants/supplier-display";

/** ค่า lnwcostKind บนโฟลเดอร์ Drive — จำโฟลเดอร์ด้วยรหัส ไม่ผูกชื่อ */
export const SUPPLIER_QUOTE_DRIVE_KIND = "supplier_quote";

/** โฟลเดอร์เก็บ PDF ใบเสนอราคาที่จับจากซัพพลายเออร์ (แนบกับเอกสารออก เช่น ใบสั่งซื้อ) */
export function supplierQuoteFolderTitle(): string {
  return `ใบเสนอราคา${SUPPLIER_LABEL}`;
}

/** appProperties บนไฟล์ PDF แนบ — ผูกเลข PO / เอกสารออก */
export const DRIVE_ATTACHED_PO_MARK = "lnwcostAttachedPo";