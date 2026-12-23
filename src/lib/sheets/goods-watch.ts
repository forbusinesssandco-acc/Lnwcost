import { createHash } from "node:crypto";
import { GOODS_WATCH_HEADERS, TAB_NAMES } from "@/constants/sheets";
import { normalizeFlexibleDate } from "@/lib/dates";
import { readIssuedSalesDocumentsCatalog } from "@/lib/issued-doc";
import type { GoodsWatchItem, GoodsWatchSource } from "@/lib/goods-watch";
import { appendTabValues, ensureWorkbookTabs, readTabValues } from "@/lib/sheets/google";
import { columnLetter, quotedSheet, writeRanges } from "@/lib/sheets/google-sheets-client";
import { cellsFor } from "@/lib/sheets/rows";
import { blankDocId } from "@/lib/sheets/blank-doc-schema";
import { issuedDocTabTitle } from "@/lib/sheets/issued-doc-tabs";
import type { SheetDeleteSnapshot } from "@/lib/sheets/mutate";
import { headerRowsForSchema } from "@/lib/sheets/sheet-header-rows";

const TAB = TAB_NAMES.goodsWatch;

export function poRecordIdsFromDeleteSnapshot(snapshot: SheetDeleteSnapshot): string[] {
  const tab = issuedDocTabTitle("po") ?? "po_documents";
  const rows = snapshot.tabs[tab] ?? [];
  return [...new Set(rows.map((row) => blankDocId(row)).filter(Boolean))];
}

async function rewriteGoodsWatchRows(token: string, spreadsheetId: string, rows: string[][]): Promise<void> {
  const width = Math.max(rows[0]?.length ?? 0, 1);
  const pad = (row: string[]) => {
    const next = row.slice(0, width);
    while (next.length < width) next.push("");
    return next;
  };
  const values = rows.map(pad);
  await writeRanges(token, spreadsheetId, [{
    range: `${quotedSheet(TAB)}!A1:${columnLetter(width - 1)}${values.length}`,
    values,
  }]);
}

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
    await appendTabValues(token, spreadsheetId, TAB, headerRowsForSchema(GOODS_WATCH_HEADERS));
    return headerRowsForSchema(GOODS_WATCH_HEADERS);
  }
  return rows;
}

export async function listGoodsWatch(token: string, spreadsheetId: string): Promise<GoodsWatchItem[]> {
  const [rows, documents] = await Promise.all([
    ensureTab(token, spreadsheetId),
    readIssuedSalesDocumentsCatalog(token, spreadsheetId, ["po"]),
  ]);
  const header = rows[0] ?? [];
  const items: GoodsWatchItem[] = [];
  const seen = new Set<string>();
  for (const row of rows.slice(1)) {
    const po = cell(row, header.indexOf("po_record_id"));
    if (po && cell(row, header.indexOf("source")) === "po") {
      if (seen.has(po)) continue;
      seen.add(po); // A cleared follow-up date keeps a closed PO off the calendar.
    }
    const item = toItem(header, row);
    if (item) items.push(item);
  }
  for (const doc of documents) {
    const poRecordId = doc.doc_id?.trim() || doc.sales_doc_id?.trim();
    if (doc.doc_kind !== "po" || !poRecordId || seen.has(poRecordId)) continue;
    const followUpDate = normalizeFlexibleDate(doc.due_date ?? "") || normalizeFlexibleDate(doc.doc_date ?? "");
    if (!followUpDate) continue;
    seen.add(poRecordId);
    items.push({
      id: `auto-po:${createHash("sha256").update(poRecordId).digest("hex")}`,
      source: "po",
      poRecordId,
      title: doc.doc_number?.trim() || poRecordId,
      supplierName: doc.counterparty_name?.trim() ?? "",
      followUpDate,
    });
  }
  return items;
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
  const rows = await ensureTab(token, spreadsheetId);
  if (input.source === "po") {
    const header = rows[0];
    const existing = rows.slice(1).find((row) => cell(row, header.indexOf("source")) === "po"
      && cell(row, header.indexOf("po_record_id")) === input.poRecordId);
    if (existing) {
      await updateGoodsWatchDate(token, spreadsheetId, cell(existing, header.indexOf("watch_id")), input.followUpDate, createdBy);
      return;
    }
  }
  await appendTabValues(token, spreadsheetId, TAB, [
    cellsFor(GOODS_WATCH_HEADERS, {
      watch_id: input.id,
      title: input.title,
      supplier_name: input.supplierName,
      po_record_id: input.poRecordId,
      follow_up_date: input.followUpDate,
      created_by: createdBy,
      source: input.source,
      created_at: new Date().toISOString(),
    }),
  ]);
}

export async function updateGoodsWatchDate(
  token: string,
  spreadsheetId: string,
  watchId: string,
  followUpDate: string,
  createdBy: string,
): Promise<boolean> {
  const rows = await ensureTab(token, spreadsheetId);
  const header = rows[0] ?? [];
  const idCol = header.indexOf("watch_id");
  const dateCol = header.indexOf("follow_up_date");
  const rowIndex = rows.findIndex((row, index) => index > 0 && cell(row, idCol) === watchId);
  if (rowIndex < 0 && watchId.startsWith("auto-po:")) {
    const item = (await listGoodsWatch(token, spreadsheetId)).find((entry) => entry.id === watchId);
    if (!item) return false;
    await addGoodsWatch(token, spreadsheetId, createdBy, { ...item, followUpDate });
    return true;
  }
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
  createdBy: string,
): Promise<boolean> {
  const rows = await ensureTab(token, spreadsheetId);
  const header = rows[0] ?? [];
  const idCol = header.indexOf("watch_id");
  if (watchId.startsWith("auto-po:") || rows.slice(1).some((row) =>
    cell(row, idCol) === watchId && cell(row, header.indexOf("source")) === "po")) {
    return updateGoodsWatchDate(token, spreadsheetId, watchId, "", createdBy);
  }
  const kept = rows.filter((row, index) => index === 0 || cell(row, idCol) !== watchId);
  if (kept.length === rows.length) return false;
  const width = Math.max(header.length, 1);
  const values = kept.map((row) => row.slice());
  if (values.length < rows.length) values.push(Array.from({ length: width }, () => ""));
  await rewriteGoodsWatchRows(token, spreadsheetId, values);
  return true;
}

/** ลบแถวปฏิทินที่ผูก PO ที่ถูกลบแล้ว (po_record_id ตรงกับรหัสใบสั่งซื้อ) */
export async function purgeGoodsWatchPoRecords(
  token: string,
  spreadsheetId: string,
  poRecordIds: string[],
): Promise<void> {
  const wanted = new Set(poRecordIds.map((id) => id.trim()).filter(Boolean));
  if (wanted.size === 0) return;
  const rows = await ensureTab(token, spreadsheetId);
  const header = rows[0] ?? [];
  const poCol = header.indexOf("po_record_id");
  const sourceCol = header.indexOf("source");
  if (poCol < 0) return;
  const kept = rows.filter((row, index) => {
    if (index === 0) return true;
    if (cell(row, sourceCol) !== "po") return true;
    const po = cell(row, poCol);
    return !po || !wanted.has(po);
  });
  if (kept.length === rows.length) return;
  await rewriteGoodsWatchRows(token, spreadsheetId, kept);
}
