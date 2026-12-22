import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import { findKindSpreadsheet } from "@/lib/sheets/google-workbook-core";
import { canonicalHeadersForTabTitle, reorderTabGrid } from "@/lib/sheets/reorder-tab-columns";
import {
  batchRead,
  columnLetter,
  listAppSpreadsheets,
  quotedSheet,
  readValues,
  spreadsheetMeta,
  writeRanges,
} from "@/lib/sheets/google-sheets-client";

async function replaceTabGridClearingWidth(
  token: string,
  spreadsheetId: string,
  tab: string,
  rows: string[][],
): Promise<void> {
  const existing = await readValues(token, spreadsheetId, tab);
  const oldWidth = Math.max(...existing.map((row) => row.length), 0);
  const width = Math.max(...rows.map((row) => row.length), 1);
  await writeRanges(
    token,
    spreadsheetId,
    [{ range: `${quotedSheet(tab)}!A1:${columnLetter(width - 1)}${rows.length}`, values: rows }],
    "USER_ENTERED",
  );
  if (existing.length > rows.length) {
    const blank = Array.from({ length: width }, () => "");
    const clear = Array.from({ length: existing.length - rows.length }, () => [...blank]);
    await writeRanges(token, spreadsheetId, [
      {
        range: `${quotedSheet(tab)}!A${rows.length + 1}:${columnLetter(width - 1)}${existing.length}`,
        values: clear,
      },
    ]);
  }
  const newWidth = Math.max(...rows.map((row) => row.length), 1);
  const rowCount = Math.max(existing.length, rows.length);
  if (oldWidth <= newWidth || rowCount === 0) return;
  const blankRow = Array.from({ length: oldWidth - newWidth }, () => "");
  await writeRanges(token, spreadsheetId, [
    {
      range: `${quotedSheet(tab)}!${columnLetter(newWidth)}1:${columnLetter(oldWidth - 1)}${rowCount}`,
      values: Array.from({ length: rowCount }, () => [...blankRow]),
    },
  ]);
}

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
    await replaceTabGridClearingWidth(token, spreadsheetId, tab.title, next.grid);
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
  for (const kind of ISSUED_DOC_KINDS) {
    const kindId = await findKindSpreadsheet(token, kind);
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