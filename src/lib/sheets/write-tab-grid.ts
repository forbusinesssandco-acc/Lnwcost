import {
  columnLetter,
  quotedSheet,
  readValues,
  writeRanges,
} from "@/lib/sheets/google-sheets-client";

/** Rewrite a tab from A1 and clear leftover rows/columns. RAW keeps leading zeros. */
export async function writeTabGridClearingWidth(
  token: string,
  spreadsheetId: string,
  tab: string,
  rows: string[][],
): Promise<void> {
  const existing = await readValues(token, spreadsheetId, tab);
  const oldWidth = Math.max(...existing.map((row) => row.length), 0);
  const width = Math.max(...rows.map((row) => row.length), 1);
  await writeRanges(token, spreadsheetId, [
    {
      range: `${quotedSheet(tab)}!A1:${columnLetter(width - 1)}${Math.max(rows.length, 1)}`,
      values: rows.length > 0 ? rows : [[]],
    },
  ]);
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
