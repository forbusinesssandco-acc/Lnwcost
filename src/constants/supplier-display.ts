/** UI/PDF label — แทน คู่ค้า/ลูกค้า/ผู้ขาย ในการแสดงผล (ดู `.cursor/rules/notice-overlay-copy.mdc`) */
export const SUPPLIER_LABEL = "ซัพพลายเออร์";

export const UNKNOWN_SUPPLIER_LABEL = "ไม่ระบุซัพพลายเออร์";

/** ค่าเก่าก่อนปรับคำเรียก */
const LEGACY_UNKNOWN_SUPPLIER_LABEL = "ไม่ระบุผู้ขาย";

export function isUnknownSupplierName(name: string): boolean {
  const t = name.trim();
  return t === "" || t === UNKNOWN_SUPPLIER_LABEL || t === LEGACY_UNKNOWN_SUPPLIER_LABEL;
}