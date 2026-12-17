import { GOODS_WATCH_HEADERS, TAB_NAMES } from "@/constants/sheets";
import type { GoodsWatchItem, GoodsWatchSource } from "@/lib/goods-watch";
import { appendTabValues, ensureWorkbookTabs, readTabValues } from "@/lib/sheets/google";
import { columnLetter, quotedSheet, writeRanges } from "@/lib/sheets/google-sheets-client";

const TAB = TAB_NAMES.goodsWatch;

function cell(row: string[], index: number): string {
  return (row[index] ?? "").trim();
}

function toItem(header: string[], row: string[]): GoodsWatchItem | null {
  const index = (name: string) => header.indexOf(name);
  const id = cell(row, index("watch_id"));
  const followUpDate = cell(row, index("follow_up_date"));
  const title = cell(row, index("title"));
  if (!id || !followUpDate || !title) return null;
  const source = cell(row, index("source")) === "po" ? "po" : "manual";
  return {
    id,
    source,
    poRecordId: cell(row, index("po_record_id")),
    title,
    supplierName: cell(row, index("supplier_name")),
    followUpDate,
  };
}

async function ensureTab(token: string, spreadsheetId: string): Promise<string[][]> {
  await ensureWorkbookTabs(token, spreadsheetId, [TAB]);
  const rows = await readTabValues(token, spreadsheetId, TAB);
  if (rows.length === 0 || !rows[0]?.some((value) => value.trim())) {
    await appendTabValues(token, spreadsheetId, TAB, [[...GOODS_WATCH_HEADERS]]);
    return [[...GOODS_WATCH_HEADERS]];
  }
  return rows;
}

export async function listGoodsWatch(token: string, spreadsheetId: string): Promise<GoodsWatchItem[]> {
  const rows = await ensureTab(token, spreadsheetId);
  const header = rows[0] ?? [];
  return rows.slice(1).map((row) => toItem(header, row)).filter((row): row is GoodsWatchItem => row != null);
}

export async function addGoodsWatch(
  token: string,
  spreadsheetId: string,
  createdBy: string,
  input: {
    id: string;
    source: GoodsWatchSource;
    poRecordId: string;
    title: string;
    supplierName: string;
    followUpDate: string;
  },
): Promise<void> {
  await ensureTab(token, spreadsheetId);
  await appendTabValues(token, spreadsheetId, TAB, [[
    input.id,
    createdBy,
    input.source,
    input.poRecordId,
    input.title,
    input.supplierName,
    input.followUpDate,
    new Date().toISOString(),
  ]]);
}

export async function updateGoodsWatchDate(
  token: string,
  spreadsheetId: string,
  watchId: string,
  followUpDate: string,
): Promise<boolean> {
  const rows = await ensureTab(token, spreadsheetId);
  const header = rows[0] ?? [];
  const idCol = header.indexOf("watch_id");
  const dateCol = header.indexOf("follow_up_date");
  const rowIndex = rows.findIndex((row, index) => index > 0 && cell(row, idCol) === watchId);
  if (rowIndex < 0 || dateCol < 0) return false;
  const next = rows[rowIndex].slice();
  while (next.length <= dateCol) next.push("");
  next[dateCol] = followUpDate;
  await writeRanges(token, spreadsheetId, [{
    range: `${quotedSheet(TAB)}!A${rowIndex + 1}:${columnLetter(next.length - 1)}${rowIndex + 1}`,
    values: [next],
  }]);
  return true;
}

export async function removeGoodsWatch(
  token: string,
  spreadsheetId: string,
  watchId: string,
): Promise<boolean> {
  const rows = await ensureTab(token, spreadsheetId);
  const header = rows[0] ?? [];
  const idCol = header.indexOf("watch_id");
  const width = Math.max(header.length, 1);
  const kept = rows.filter((row, index) => index === 0 || cell(row, idCol) !== watchId);
  if (kept.length === rows.length) return false;
  const pad = (row: string[]) => {
    const next = row.slice(0, width);
    while (next.length < width) next.push("");
    return next;
  };
  const values = kept.map(pad);
  if (values.length < rows.length) values.push(Array.from({ length: width }, () => ""));
  await writeRanges(token, spreadsheetId, [{
    range: `${quotedSheet(TAB)}!A1:${columnLetter(width - 1)}${values.length}`,
    values,
  }]);
  return true;
}
