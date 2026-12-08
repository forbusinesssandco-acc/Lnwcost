export function sheetTitleFromRange(range: string): string {
  const bang = range.indexOf("!");
  if (bang < 0) return range.trim();
  const quoted = range.slice(0, bang);
  if (quoted.startsWith("'") && quoted.endsWith("'")) {
    return quoted.slice(1, -1).replace(/''/g, "'");
  }
  return quoted;
}

/** 1-based column index (A = 1, AD = 30). */
export function columnIndexFromLetters(letters: string): number {
  let index = 0;
  for (const ch of letters.toUpperCase()) {
    index = index * 26 + (ch.charCodeAt(0) - 64);
  }
  return index;
}

/** Inclusive 1-based end column and row for a values write. */
export function writeExtentFromRange(
  range: string,
  values: string[][],
): { endColumn: number; endRow: number } {
  const a1 = range.slice(range.indexOf("!") + 1);
  const block = /^([A-Za-z]+)(\d+):([A-Za-z]+)(\d+)$/.exec(a1);
  if (block) {
    return {
      endColumn: columnIndexFromLetters(block[3]),
      endRow: Number(block[4]),
    };
  }
  const single = /^([A-Za-z]+)(\d+)$/.exec(a1);
  const width = Math.max(...values.map((row) => row.length), 1);
  const height = Math.max(values.length, 1);
  if (!single) {
    return { endColumn: width, endRow: height };
  }
  const startCol = columnIndexFromLetters(single[1]);
  const startRow = Number(single[2]);
  return {
    endColumn: startCol + width - 1,
    endRow: startRow + height - 1,
  };
}

export interface SheetGridProps {
  title: string;
  sheetId: number;
  columnCount?: number;
  rowCount?: number;
}

export function gridResizeRequests(
  sheets: SheetGridProps[],
  needs: Map<string, { columnCount: number; rowCount: number }>,
): { updateSheetProperties: { properties: { sheetId: number; gridProperties: { columnCount: number; rowCount: number } }; fields: string } }[] {
  const byTitle = new Map(sheets.map((sheet) => [sheet.title, sheet]));
  const requests: ReturnType<typeof gridResizeRequests> = [];
  for (const [title, need] of needs) {
    const sheet = byTitle.get(title);
    if (!sheet || sheet.columnCount == null || sheet.rowCount == null) continue;
    const columnCount = Math.max(need.columnCount, sheet.columnCount);
    const rowCount = Math.max(need.rowCount, sheet.rowCount);
    if (columnCount <= sheet.columnCount && rowCount <= sheet.rowCount) continue;
    requests.push({
      updateSheetProperties: {
        properties: {
          sheetId: sheet.sheetId,
          gridProperties: { columnCount, rowCount },
        },
        fields: "gridProperties.columnCount,gridProperties.rowCount",
      },
    });
  }
  return requests;
}

export function gridNeedsForWrites(data: { range: string; values: string[][] }[]): Map<string, { columnCount: number; rowCount: number }> {
  const needs = new Map<string, { columnCount: number; rowCount: number }>();
  for (const entry of data) {
    const title = sheetTitleFromRange(entry.range);
    const { endColumn, endRow } = writeExtentFromRange(entry.range, entry.values);
    const prev = needs.get(title) ?? { columnCount: 0, rowCount: 0 };
    needs.set(title, {
      columnCount: Math.max(prev.columnCount, endColumn),
      rowCount: Math.max(prev.rowCount, endRow),
    });
  }
  return needs;
}