import { isThaiLabelRow } from "@/lib/sheets/sheet-header-rows";
import { googleFetch, gridCells, quotedSheet, spreadsheetMeta } from "@/lib/sheets/google-sheets-client";

const SHEETS_V4 = "https://sheets.googleapis.com/v4/spreadsheets";

async function readTabFirstTwoRows(
  token: string,
  spreadsheetId: string,
  titles: string[],
): Promise<Map<string, string[][]>> {
  const found = new Map<string, string[][]>();
  if (titles.length === 0) return found;
  const params = new URLSearchParams();
  for (const title of titles) params.append("ranges", `${quotedSheet(title)}!1:2`);
  params.set("majorDimension", "ROWS");
  const data = await googleFetch<{ valueRanges?: { values?: unknown[][] }[] }>(
    token,
    `${SHEETS_V4}/${spreadsheetId}/values:batchGet?${params}`,
  );
  titles.forEach((title, index) => {
    found.set(title, gridCells(data.valueRanges?.[index]?.values));
  });
  return found;
}

export function planThaiLabelRowDeletes(
  sheets: { title: string; sheetId: number }[],
  prefixes: Map<string, string[][]>,
): { title: string; sheetId: number }[] {
  const targets: { title: string; sheetId: number }[] = [];
  for (const sheet of sheets) {
    const rows = prefixes.get(sheet.title) ?? [];
    const headerRow = rows[0] ?? [];
    const labelRow = rows[1] ?? [];
    if (!isThaiLabelRow(headerRow, labelRow)) continue;
    targets.push(sheet);
  }
  return targets;
}

/** ลบแถวคำอธิบายภาษาไทย (แถว 2) เมื่อตรวจพบรูปแบบมาตรฐานของแอป */
export async function removeThaiLabelRowsFromSpreadsheet(
  token: string,
  spreadsheetId: string,
): Promise<{ removedTabs: string[] }> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const sheetEntries = meta.sheets.filter(
    (sheet): sheet is { title: string; sheetId: number } =>
      Boolean(sheet.title?.trim()) && sheet.sheetId != null,
  );
  const prefixes = await readTabFirstTwoRows(
    token,
    spreadsheetId,
    sheetEntries.map((sheet) => sheet.title),
  );
  const targets = planThaiLabelRowDeletes(sheetEntries, prefixes);
  if (targets.length === 0) return { removedTabs: [] };

  await googleFetch(token, `${SHEETS_V4}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: targets.map((sheet) => ({
        deleteDimension: {
          range: { sheetId: sheet.sheetId, dimension: "ROWS", startIndex: 1, endIndex: 2 },
        },
      })),
    }),
  });
  return { removedTabs: targets.map((sheet) => sheet.title) };
}