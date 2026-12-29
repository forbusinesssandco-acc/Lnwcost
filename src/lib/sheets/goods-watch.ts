import { createHash } from "node:crypto";
import { GOODS_WATCH_HEADERS, PO_RECEIPT_HEADERS, TAB_NAMES } from "@/constants/sheets";
import { normalizeFlexibleDate } from "@/lib/dates";
import { readIssuedSalesDocumentDetail, readIssuedSalesDocumentsCatalog } from "@/lib/issued-doc";
import type { GoodsWatchItem, GoodsWatchSource } from "@/lib/goods-watch";
import { suggestPoReceiptType, type PoReceiptEvent, type PoReceiptLine, type PoReceiptType } from "@/lib/goods-watch";
import { appendTabValues, ensureWorkbookTabs, readTabValues } from "@/lib/sheets/google";
import { columnLetter, quotedSheet, writeRanges } from "@/lib/sheets/google-sheets-client";
import { tokenKey } from "@/lib/sheets/quota";
import { cellsFor } from "@/lib/sheets/rows";
import { blankDocId } from "@/lib/sheets/blank-doc-schema";
import { issuedDocTabTitle } from "@/lib/sheets/issued-doc-tabs";
import type { SheetDeleteSnapshot } from "@/lib/sheets/mutate";
import { headerRowsForSchema } from "@/lib/sheets/sheet-header-rows";

const TAB = TAB_NAMES.goodsWatch;
const RECEIPTS_TAB = TAB_NAMES.poReceipts;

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

const LIST_CACHE_MS = 20_000;
const listCache = new Map<string, { at: number; value: GoodsWatchItem[] }>();
const listInflight = new Map<string, Promise<GoodsWatchItem[]>>();

function listCacheKey(token: string, spreadsheetId: string) {
  return `${tokenKey(token)}:${spreadsheetId}`;
}

function dropGoodsWatchListCache(token: string, spreadsheetId: string) {
  const key = listCacheKey(token, spreadsheetId);
  listCache.delete(key);
  listInflight.delete(key);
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

async function ensureReceiptsTab(token: string, spreadsheetId: string): Promise<string[][]> {
  await ensureWorkbookTabs(token, spreadsheetId, [RECEIPTS_TAB]);
  const rows = await readTabValues(token, spreadsheetId, RECEIPTS_TAB);
  if (rows.length === 0 || !rows[0]?.some((value) => value.trim())) {
    await appendTabValues(token, spreadsheetId, RECEIPTS_TAB, headerRowsForSchema(PO_RECEIPT_HEADERS));
    return headerRowsForSchema(PO_RECEIPT_HEADERS);
  }
  return rows;
}

function numeric(value: string): number {
  const parsed = Number(value.replaceAll(",", "").trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export async function readPoReceiptLines(
  token: string,
  spreadsheetId: string,
  poRecordId: string,
): Promise<PoReceiptLine[] | null> {
  const detail = await readIssuedSalesDocumentDetail(token, spreadsheetId, "po", poRecordId);
  if (!detail) return null;
  const rows = await ensureReceiptsTab(token, spreadsheetId);
  const header = rows[0] ?? [];
  const index = (name: string) => header.indexOf(name);
  const history: PoReceiptEvent[] = rows.slice(1)
    .filter((row) => cell(row, index("po_record_id")) === poRecordId)
    .map((row) => ({
      id: cell(row, index("receipt_id")),
      itemRowId: cell(row, index("item_row_id")),
      itemName: cell(row, index("item_name")),
      type: (cell(row, index("receipt_type")) === "shipping" ? "shipping" : "goods") as PoReceiptType,
      quantity: numeric(cell(row, index("quantity"))),
      unit: cell(row, index("unit")),
      receivedDate: cell(row, index("received_date")),
      receivedBy: cell(row, index("received_by")),
    }))
    .filter((event) => event.id);

  return detail.lines.map((row, lineIndex) => {
    const id = row.item_row_id?.trim() || `${poRecordId}:line:${row.line_no?.trim() || lineIndex + 1}`;
    const name = row.item_name?.trim() || "รายการไม่มีชื่อ";
    const seenReceipts = new Set<string>();
    let acceptedQuantity = 0;
    const orderedHistory = history.filter((event) => event.itemRowId === id);
    const lineHistory = orderedHistory.filter((event) => {
      if (seenReceipts.has(event.id)) return false;
      seenReceipts.add(event.id);
      if (acceptedQuantity + event.quantity > numeric(row.original_qty ?? "") + 1e-9) return false;
      acceptedQuantity += event.quantity;
      return true;
    });
    const type = suggestPoReceiptType(name);
    return {
      id,
      name,
      quantity: numeric(row.original_qty ?? ""),
      unit: row.original_unit?.trim() ?? "",
      suggestedType: type,
      receivedQuantity: lineHistory.filter((event) => event.type === "goods").reduce((sum, event) => sum + event.quantity, 0),
      receivedShippingQuantity: lineHistory.filter((event) => event.type === "shipping").reduce((sum, event) => sum + event.quantity, 0),
      totalRecordedQuantity: lineHistory.reduce((sum, event) => sum + event.quantity, 0),
      history: lineHistory,
    };
  });
}

export async function addPoReceipt(
  token: string,
  spreadsheetId: string,
  createdBy: string,
  input: { poRecordId: string; itemRowId: string; quantity: number; unit: string; receivedDate: string; type: PoReceiptType; receiptId: string; actorSub: string },
): Promise<"ok" | "not-found" | "over-received"> {
  const receiptRows = await ensureReceiptsTab(token, spreadsheetId);
  const receiptHeader = receiptRows[0] ?? [];
  if (receiptRows.slice(1).some((row) => cell(row, receiptHeader.indexOf("receipt_id")) === input.receiptId)) {
    const previous = await readPoReceiptLines(token, spreadsheetId, input.poRecordId);
    return previous?.some((line) => line.history.some((event) => event.id === input.receiptId)) ? "ok" : "over-received";
  }
  const lines = await readPoReceiptLines(token, spreadsheetId, input.poRecordId);
  const line = lines?.find((item) => item.id === input.itemRowId);
  if (!line) return "not-found";
  if (line.totalRecordedQuantity + input.quantity > line.quantity + 1e-9) return "over-received";
  await ensureReceiptsTab(token, spreadsheetId);
  await appendTabValues(token, spreadsheetId, RECEIPTS_TAB, [cellsFor(PO_RECEIPT_HEADERS, {
    receipt_id: input.receiptId,
    po_record_id: input.poRecordId,
    item_row_id: line.id,
    item_name: line.name,
    receipt_type: input.type,
    quantity: String(input.quantity),
    unit: input.unit.trim() || line.unit,
    received_date: input.receivedDate,
    received_by: createdBy,
    received_by_sub: input.actorSub,
    created_at: new Date().toISOString(),
  })]);
  const current = await readPoReceiptLines(token, spreadsheetId, input.poRecordId);
  return current?.some((item) => item.history.some((event) => event.id === input.receiptId)) ? "ok" : "over-received";
}

export async function listGoodsWatch(token: string, spreadsheetId: string): Promise<GoodsWatchItem[]> {
  const key = listCacheKey(token, spreadsheetId);
  const cached = listCache.get(key);
  if (cached && Date.now() - cached.at < LIST_CACHE_MS) return cached.value;
  const pending = listInflight.get(key);
  if (pending) return pending;
  const run = loadGoodsWatchList(token, spreadsheetId)
    .then((value) => {
      listCache.set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => {
      if (listInflight.get(key) === run) listInflight.delete(key);
    });
  listInflight.set(key, run);
  return run;
}

async function loadGoodsWatchList(token: string, spreadsheetId: string): Promise<GoodsWatchItem[]> {
  const [rows, documents] = await Promise.all([
    ensureTab(token, spreadsheetId),
    readIssuedSalesDocumentsCatalog(token, spreadsheetId, ["po"]),
  ]);
  const header = rows[0] ?? [];
  const items: GoodsWatchItem[] = [];
  const seen = new Set<string>();
  const seenIds = new Set<string>();
  for (const row of rows.slice(1)) {
    const id = cell(row, header.indexOf("watch_id"));
    if (id && seenIds.has(id)) continue;
    if (id) seenIds.add(id);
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
  dropGoodsWatchListCache(token, spreadsheetId);
  const rows = await ensureTab(token, spreadsheetId);
  const header = rows[0] ?? [];
  if (rows.slice(1).some((row) => cell(row, header.indexOf("watch_id")) === input.id)) return;
  if (input.source === "po") {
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
  dropGoodsWatchListCache(token, spreadsheetId);
}

export async function updateGoodsWatchDate(
  token: string,
  spreadsheetId: string,
  watchId: string,
  followUpDate: string,
  createdBy: string,
): Promise<boolean> {
  dropGoodsWatchListCache(token, spreadsheetId);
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
  dropGoodsWatchListCache(token, spreadsheetId);
  return true;
}

export async function removeGoodsWatch(
  token: string,
  spreadsheetId: string,
  watchId: string,
  createdBy: string,
): Promise<boolean> {
  dropGoodsWatchListCache(token, spreadsheetId);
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
  while (values.length < rows.length) values.push(Array.from({ length: width }, () => ""));
  await rewriteGoodsWatchRows(token, spreadsheetId, values);
  dropGoodsWatchListCache(token, spreadsheetId);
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
  dropGoodsWatchListCache(token, spreadsheetId);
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
  const clearedTail = [
    ...kept,
    ...Array.from({ length: rows.length - kept.length }, () => Array.from({ length: Math.max(header.length, 1) }, () => "")),
  ];
  await rewriteGoodsWatchRows(token, spreadsheetId, clearedTail);
  dropGoodsWatchListCache(token, spreadsheetId);
}
