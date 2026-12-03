import { REQUIRED_TABS } from "@/constants/sheets";

/** Meta tab suffix — cost tab `Foo` pairs with `Foo__meta`. */
export const PROJECT_META_SUFFIX = "__meta";

/** ตั้งมาร์กอัปในแท็บ meta ทีหลัง — สร้าง Project ใช้ค่านี้ก่อน */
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
  "% บวกเพิ่ม",
  "ยอดบวกเพิ่ม",
  "วันที่ซื้อ",
  "บริษัทที่ซื้อสินค้า",
  "หมายเหตุ",
] as const;

/** Project settings + milestones (phase 1: markup + placeholder milestones). */
export const PROJECT_META_HEADERS = [
  "project_tab",
  "markup_pct",
  "milestone",
  "milestone_date",
  "calendar_event_id",
  "note",
] as const;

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