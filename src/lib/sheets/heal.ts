import { REQUIRED_TABS } from "@/constants/sheets";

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

/** Every required tab exists and its first row already contains the app headers. */
export function gridsMatchAppSchema(found: SheetSnapshot[]): boolean {
  const byTitle = new Map(found.map((sheet) => [sheet.title, new Set(sheet.headers)]));
  return REQUIRED_TABS.every((tab) => {
    const present = byTitle.get(tab.title);
    return Boolean(present && tab.headers.every((header) => present.has(header)));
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
