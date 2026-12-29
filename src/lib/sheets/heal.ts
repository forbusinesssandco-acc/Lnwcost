import { REQUIRED_TABS } from "@/constants/sheets";

export const structuredAddressFields = [
  "address_line1", "address_line2", "address_subdistrict", "address_district",
  "address_province", "address_postal_code", "address_country_code",
];

/** An unnamed column can still contain user data below row one. */
export function appendMissingHeaders(rows: string[][], missing: string[]) {
  const start = rows.reduce((width, row) => Math.max(width, row.length), 0);
  const header = (rows[0] ??= []);
  while (header.length < start) header.push("");
  header.push(...missing);
  return start;
}

export interface SheetSnapshot {
  title: string;
  headers: string[];
}

export interface HealPlan {
  createTabs: string[];
  appendHeaders: { tab: string; headers: string[] }[];
}

/** Tabs Google renamed after two creates raced, e.g. purchases_conflict123. */
export function conflictSheetTitles(titles: string[]): string[] {
  return titles.filter((title) => /_conflict\d+$/.test(title));
}

/** No cell has text. A default Google sheet with an empty Sheet1 counts. */
export function workbookCellsAreEmpty(grids: string[][][]): boolean {
  return grids.every((rows) => rows.every((row) => row.every((cell) => cell.trim() === "")));
}

/** Recognize pre-migration files; the heal plan still requires all new fields. */
export function gridsMatchAppSchema(found: SheetSnapshot[]): boolean {
  const byTitle = new Map(found.map((sheet) => [sheet.title, new Set(sheet.headers)]));
  return REQUIRED_TABS.every((tab) => {
    const present = byTitle.get(tab.title);
    return Boolean(present && tab.headers.every((header) => present.has(header)));
  });
}

const MAIN_DATABASE_CORE_TABS = ["companies", "suppliers", "quotes_and_bills", "line_items"] as const;

/** Database workbook that heal can finish — missing new tabs such as po_receipts still count. */
export function gridsCanBeMainDatabase(found: SheetSnapshot[]): boolean {
  const byTitle = new Map(found.map((sheet) => [sheet.title, new Set(sheet.headers)]));
  if (!MAIN_DATABASE_CORE_TABS.every((title) => byTitle.has(title))) return false;
  return REQUIRED_TABS.every((tab) => {
    const present = byTitle.get(tab.title);
    if (!present) return true;
    return tab.headers.every((header) => present.has(header));
  });
}

export function planSheetHeal(found: SheetSnapshot[]): HealPlan {
  const byTitle = new Map(found.map((sheet) => [sheet.title, sheet.headers]));
  const createTabs: string[] = [];
  const appendHeaders: HealPlan["appendHeaders"] = [];

  for (const tab of REQUIRED_TABS) {
    const headers = byTitle.get(tab.title);
    if (!headers) {
      createTabs.push(tab.title);
      continue;
    }
    const present = new Set(headers);
    const missing = tab.headers.filter((header) => !present.has(header));
    if (missing.length > 0) appendHeaders.push({ tab: tab.title, headers: [...missing] });
  }

  return { createTabs, appendHeaders };
}
