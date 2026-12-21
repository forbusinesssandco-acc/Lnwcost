import { REQUIRED_TABS } from "@/constants/sheets";

/** แท็บการตั้งค่ารุ่นเก่า `Foo__meta` — เลิกใช้แล้ว เหลือไว้เพื่อย้ายและลบของเดิม */
export const PROJECT_META_SUFFIX = "__meta";

/** % บวกเพิ่มตั้งต้นของโปรเจกต์ใหม่ — หลังจากนั้นใช้ % ของแถวล่าสุด */
export const DEFAULT_PROJECT_MARKUP_PCT = 20;

export const PROJECT_COST_HEADERS = [
  "ลำดับ",
  "รายการ",
  "จำนวน",
  "ราคา",
  "ราคา Vat/ชิ้น",
  "จำนวน x Vat",
  "จำนวน x ราคา",
  "ส่วนลด",
  "ยอดจ่ายจริง",
  "ยอดบวกเพิ่ม",
  "ส่วนที่บวกเพิ่ม",
  "วันที่ซื้อ",
  "บริษัทที่ซื้อสินค้า",
  "หมายเหตุ",
  "% บวกเพิ่ม",
] as const;

/** หัวคอลัมน์ J ของชีตรุ่นเก่า (ชื่อไม่ตรงค่า) — เจอแล้วเขียนหัวแถวใหม่ */
export const LEGACY_PROJECT_COST_HEADER_J = "% บวกเพิ่ม";

const SYSTEM_TAB_TITLES = new Set<string>(REQUIRED_TABS.map((tab) => tab.title));

export function projectMetaTabTitle(costTab: string): string {
  return `${costTab.trim()}${PROJECT_META_SUFFIX}`;
}

export function isProjectMetaTab(title: string): boolean {
  return title.trim().endsWith(PROJECT_META_SUFFIX);
}

export function isSystemSheetTab(title: string): boolean {
  return SYSTEM_TAB_TITLES.has(title.trim());
}

/** Cost/expense tab (not Lnwcost schema, not meta). */
export function isProjectCostTab(title: string): boolean {
  const trimmed = title.trim();
  if (!trimmed) return false;
  if (isProjectMetaTab(trimmed)) return false;
  if (isSystemSheetTab(trimmed)) return false;
  return true;
}