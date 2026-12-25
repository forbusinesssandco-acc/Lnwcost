import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import { listMarkedKindSpreadsheets, resolveKindSpreadsheetId } from "@/lib/sheets/google-workbook-core";
import { canonicalHeadersForTabTitle, reorderTabGrid } from "@/lib/sheets/reorder-tab-columns";
import {
  batchRead,
  listAppSpreadsheets,
  spreadsheetMeta,
} from "@/lib/sheets/google-sheets-client";
import { writeTabGridClearingWidth } from "@/lib/sheets/write-tab-grid";

export async function migrateSpreadsheetColumnOrder(
  token: string,
  spreadsheetId: string,
): Promise<{ tabs: string[]; skipped: string[] }> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const schemaTabs = meta.sheets
    .map((sheet) => sheet.title)
    .map((title) => ({ title, headers: canonicalHeadersForTabTitle(title) }))
    .filter((tab): tab is { title: string; headers: readonly string[] } => Boolean(tab.headers));

  const titles = schemaTabs.map((tab) => tab.title);
  const grids = await batchRead(token, spreadsheetId, titles, "FORMULA");
  const changedTabs: string[] = [];
  const skipped: string[] = [];

  for (const tab of schemaTabs) {
    const grid = grids.get(tab.title) ?? [];
    const next = reorderTabGrid(grid, tab.headers);
    if (!next.changed) {
      skipped.push(tab.title);
      continue;
    }
    await writeTabGridClearingWidth(token, spreadsheetId, tab.title, next.grid);
    changedTabs.push(tab.title);
  }
  return { tabs: changedTabs, skipped };
}

/** ชีตหลัก + ชีตแยกตามชนิดใบออกที่เชื่อมกับบัญชีนี้ */
export async function migrateWorkbookColumnOrder(
  token: string,
  spreadsheetId: string,
): Promise<{ spreadsheets: Record<string, { tabs: string[]; skipped: string[] }> }> {
  const spreadsheets: Record<string, { tabs: string[]; skipped: string[] }> = {};
  spreadsheets[spreadsheetId] = await migrateSpreadsheetColumnOrder(token, spreadsheetId);

  const kindIds = new Set<string>();
  const marked = await listMarkedKindSpreadsheets(token);
  for (const kind of ISSUED_DOC_KINDS) {
    const kindId = await resolveKindSpreadsheetId(token, kind, marked);
    if (!kindId || kindId === spreadsheetId || kindIds.has(kindId)) continue;
    kindIds.add(kindId);
    spreadsheets[kindId] = await migrateSpreadsheetColumnOrder(token, kindId);
  }
  return { spreadsheets };
}

/** ทุกสเปรดชีตที่แอปเห็นใน Drive (ไม่ลบชีต แค่เรียงคอลัมน์แท็บระบบ) */
export async function migrateAllAppSpreadsheetsColumnOrder(
  token: string,
): Promise<{ spreadsheets: Record<string, { tabs: string[]; skipped: string[] }> }> {
  const files = await listAppSpreadsheets(token, false);
  const spreadsheets: Record<string, { tabs: string[]; skipped: string[] }> = {};
  for (const file of files) {
    spreadsheets[file.id] = await migrateSpreadsheetColumnOrder(token, file.id);
  }
  return { spreadsheets };
}