import { SUPPLIER_LABEL } from "@/constants/supplier-display";

/** ค่า lnwcostKind บนโฟลเดอร์ Drive — จำโฟลเดอร์ด้วยรหัส ไม่ผูกชื่อ */
export const SUPPLIER_QUOTE_DRIVE_KIND = "supplier_quote";

/** ชนิดเอกสารออกเองที่มีโฟลเดอร์ Drive แยกตาม lnwcostKind */
export const ISSUED_DRIVE_FOLDER_KINDS = [
  "po",
  "pqt",
  "inv",
  "dn",
  "ivi",
  "bn",
  "rcpt",
] as const;

/** โฟลเดอร์ชีตโปรเจกต์ — แยกจากฐานข้อมูลรวม */
export const PROJECT_DRIVE_FOLDER_KIND = "project" as const;

export function projectDriveFolderTitle(): string {
  return "โปรเจกต์";
}

export const LNWCOST_MARKED_DRIVE_FOLDER_KINDS = [
  ...ISSUED_DRIVE_FOLDER_KINDS,
  SUPPLIER_QUOTE_DRIVE_KIND,
  PROJECT_DRIVE_FOLDER_KIND,
] as const;

/** โฟลเดอร์เก็บ PDF ใบเสนอราคาที่จับจากซัพพลายเออร์ (แนบกับเอกสารออก เช่น ใบสั่งซื้อ) */
export function supplierQuoteFolderTitle(): string {
  return `ใบเสนอราคา${SUPPLIER_LABEL}`;
}

/** appProperties บนไฟล์ PDF แนบ — ผูกเลข PO / เอกสารออก */
export const DRIVE_ATTACHED_PO_MARK = "lnwcostAttachedPo";