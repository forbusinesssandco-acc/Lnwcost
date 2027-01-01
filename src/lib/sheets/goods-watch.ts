import { createHash } from "node:crypto";
import {
  GOODS_WATCH_HEADERS,
  ISSUED_DOC_KINDS,
  PO_RECEIPT_HEADERS,
  TAB_NAMES,
  WORK_CHECKLIST_HEADERS,
  WORK_EVENT_HEADERS,
  WORK_STATUS_HEADERS,
} from "@/constants/sheets";
import { normalizeFlexibleDate } from "@/lib/dates";
import { driveFileIdFromUrl } from "@/lib/drive/files";
import { readIssuedSalesDocumentDetail, readIssuedSalesDocumentsCatalog } from "@/lib/issued-doc";
import {
  DEFAULT_WORK_STATUSES,
  type GoodsWatchItem,
  type GoodsWatchSource,
  type WorkBoard,
  type WorkChecklistItem,
  type WorkEvent,
  type WorkStatus,
} from "@/lib/goods-watch";
import { suggestPoReceiptType, type PoReceiptEvent, type PoReceiptLine, type PoReceiptType } from "@/lib/goods-watch";
import { normalizeWorkStatusCardTone } from "@/lib/work-status-card-tone";
import { isDbConfigured } from "@/lib/db/client";
import { withSheetMutationLock } from "@/lib/db/sheet-mutation-lock";
import { appendTabValues, ensureWorkbookTabs, readTabValues } from "@/lib/sheets/google";
import { batchRead, columnLetter, quotedSheet, writeRanges } from "@/lib/sheets/google-sheets-client";
import { tokenKey } from "@/lib/sheets/quota";
import { cellsFor } from "@/lib/sheets/rows";
import { blankDocId } from "@/lib/sheets/blank-doc-schema";
import { issuedDocTabTitle } from "@/lib/sheets/issued-doc-tabs";
import type { SheetDeleteSnapshot } from "@/lib/sheets/mutate";
import { headerRowsForSchema, planSchemaHeaderWrite } from "@/lib/sheets/sheet-header-rows";

const TAB = TAB_NAMES.goodsWatch;
const RECEIPTS_TAB = TAB_NAMES.poReceipts;

export function poRecordIdsFromDeleteSnapshot(snapshot: SheetDeleteSnapshot): string[] {
  const tab = issuedDocTabTitle("po") ?? "po_documents";
  const rows = snapshot.tabs[tab] ?? [];
  return [...new Set(rows.map((row) => blankDocId(row)).filter(Boolean))];
}

export function docIdsFromDeleteSnapshot(snapshot: SheetDeleteSnapshot): string[] {
  const ids = new Set<string>();
  for (const [tab, rows] of Object.entries(snapshot.tabs)) {
    const issued = ISSUED_DOC_KINDS.some((kind) => issuedDocTabTitle(kind) === tab);
    if (!issued && tab !== TAB_NAMES.quotes) continue;
    for (const row of rows) {
      const id = blankDocId(row) || (row.doc_id ?? "").trim();
      if (id) ids.add(id);
    }
  }
  return [...ids];
}

async function rewriteTabRows(token: string, spreadsheetId: string, tab: string, rows: string[][]): Promise<void> {
  const width = Math.max(rows[0]?.length ?? 0, 1);
  const pad = (row: string[]) => {
    const next = row.slice(0, width);
    while (next.length < width) next.push("");
    return next;
  };
  const values = rows.map(pad);
  await writeRanges(token, spreadsheetId, [{
    range: `${quotedSheet(tab)}!A1:${columnLetter(width - 1)}${values.length}`,
    values,
  }]);
}

function cell(row: string[], index: number): string {
  return (row[index] ?? "").trim();
}

function sourceOf(value: string): GoodsWatchSource {
  if (value === "po" || value === "issued" || value === "captured") return value;
  return "manual";
}

function toItem(header: string[], row: string[]): GoodsWatchItem | null {
  const index = (name: string) => header.indexOf(name);
  const id = cell(row, index("watch_id"));
  const followUpDate = cell(row, index("follow_up_date"));
  const title = cell(row, index("title"));
  if (!id || !followUpDate || !title) return null;
  const source = sourceOf(cell(row, index("source")));
  const poRecordId = cell(row, index("po_record_id"));
  const docKind = cell(row, index("doc_kind")) || (source === "po" ? "po" : "");
  const docId = cell(row, index("doc_id")) || poRecordId;
  return {
    id,
    source,
    poRecordId,
    title,
    supplierName: cell(row, index("supplier_name")),
    followUpDate,
    statusId: cell(row, index("status_id")) || "todo",
    projectTitle: cell(row, index("project_title")),
    docKind,
    docId,
    docNumber: cell(row, index("doc_number")) || title,
    driveFileId: cell(row, index("drive_file_id")),
    docMissing: cell(row, index("doc_missing")) === "true",
    detail: cell(row, index("detail")),
  };
}

const LIST_CACHE_MS = 20_000;
const listCache = new Map<string, { at: number; value: WorkBoard }>();
const listInflight = new Map<string, Promise<WorkBoard>>();

function listCacheKey(token: string, spreadsheetId: string) {
  return `${tokenKey(token)}:${spreadsheetId}`;
}

function dropGoodsWatchListCache(token: string, spreadsheetId: string) {
  const key = listCacheKey(token, spreadsheetId);
  listCache.delete(key);
  listInflight.delete(key);
}

async function ensureSchemaTab(
  token: string,
  spreadsheetId: string,
  tab: string,
  headers: readonly string[],
): Promise<string[][]> {
  await ensureWorkbookTabs(token, spreadsheetId, [tab]);
  const rows = await readTabValues(token, spreadsheetId, tab);
  const plan = planSchemaHeaderWrite(rows, headers);
  if (!plan) return rows;
  if (plan.kind === "full") {
    await writeRanges(token, spreadsheetId, [{
      range: `${quotedSheet(tab)}!A1`,
      values: plan.values,
    }]);
    return plan.values;
  }
  await writeRanges(token, spreadsheetId, [{
    range: `${quotedSheet(tab)}!A1:${columnLetter(Math.max((rows[0]?.length ?? 1) - 1, 0))}1`,
    values: [rows[0] ?? []],
  }]);
  return rows;
}

async function ensureTab(token: string, spreadsheetId: string): Promise<string[][]> {
  return ensureSchemaTab(token, spreadsheetId, TAB, GOODS_WATCH_HEADERS);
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
  dropGoodsWatchListCache(token, spreadsheetId);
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
  dropGoodsWatchListCache(token, spreadsheetId);
  return current?.some((item) => item.history.some((event) => event.id === input.receiptId)) ? "ok" : "over-received";
}

function parseChecklist(rows: string[][]): WorkChecklistItem[] {
  const header = rows[0] ?? [];
  const index = (name: string) => header.indexOf(name);
  return rows.slice(1).flatMap((row) => {
    const id = cell(row, index("item_id"));
    const watchId = cell(row, index("watch_id"));
    const title = cell(row, index("title"));
    if (!id || !watchId || !title) return [];
    return [{
      id,
      watchId,
      title,
      dueDate: cell(row, index("due_date")),
      done: cell(row, index("done")) === "true",
      sort: Number(cell(row, index("sort"))) || 0,
    }];
  });
}

function parseEvents(rows: string[][]): WorkEvent[] {
  const header = rows[0] ?? [];
  const index = (name: string) => header.indexOf(name);
  return rows.slice(1).flatMap((row) => {
    const id = cell(row, index("event_id"));
    const watchId = cell(row, index("watch_id"));
    if (!id || !watchId) return [];
    return [{
      id,
      watchId,
      eventDate: cell(row, index("event_date")),
      note: cell(row, index("note")),
      createdBy: cell(row, index("created_by")),
    }];
  });
}

function parseStatuses(rows: string[][]): WorkStatus[] {
  const header = rows[0] ?? [];
  const index = (name: string) => header.indexOf(name);
  const statuses = rows.slice(1).flatMap((row) => {
    const id = cell(row, index("status_id"));
    const label = cell(row, index("label"));
    if (!id || !label) return [];
    return [{
      id,
      label,
      isDone: cell(row, index("is_done")) === "true",
      sort: Number(cell(row, index("sort"))) || 0,
      tone: normalizeWorkStatusCardTone(cell(row, index("card_tone"))),
    }];
  });
  return statuses.sort((a, b) => a.sort - b.sort);
}

async function seedStatuses(token: string, spreadsheetId: string, rows: string[][]): Promise<WorkStatus[]> {
  const parsed = parseStatuses(rows);
  if (parsed.length > 0) return parsed;
  await appendTabValues(token, spreadsheetId, TAB_NAMES.workStatuses, DEFAULT_WORK_STATUSES.map((status) => cellsFor(WORK_STATUS_HEADERS, {
    status_id: status.id,
    label: status.label,
    is_done: status.isDone ? "true" : "false",
    sort: String(status.sort),
    card_tone: status.tone,
  })));
  return DEFAULT_WORK_STATUSES;
}

function receiptEventsForWatch(receiptRows: string[][], items: GoodsWatchItem[]): WorkEvent[] {
  const header = receiptRows[0] ?? [];
  const index = (name: string) => header.indexOf(name);
  const byPo = new Map(items.filter((item) => item.poRecordId).map((item) => [item.poRecordId, item.id]));
  return receiptRows.slice(1).flatMap((row) => {
    const receiptId = cell(row, index("receipt_id"));
    const po = cell(row, index("po_record_id"));
    const watchId = byPo.get(po);
    if (!receiptId || !watchId) return [];
    const type = cell(row, index("receipt_type")) === "shipping" ? "ค่าขนส่ง" : "สินค้า";
    const qty = cell(row, index("quantity"));
    const unit = cell(row, index("unit"));
    const name = cell(row, index("item_name"));
    return [{
      id: `receipt:${receiptId}`,
      watchId,
      eventDate: cell(row, index("received_date")),
      note: `รับ${type} ${qty} ${unit} · ${name}`.trim(),
      createdBy: cell(row, index("received_by")),
    }];
  });
}

export async function listWorkBoard(token: string, spreadsheetId: string): Promise<WorkBoard> {
  const key = listCacheKey(token, spreadsheetId);
  const cached = listCache.get(key);
  if (cached && Date.now() - cached.at < LIST_CACHE_MS) return cached.value;
  const pending = listInflight.get(key);
  if (pending) return pending;
  const run = loadWorkBoard(token, spreadsheetId)
    .then((value) => {
      if (listInflight.get(key) === run) listCache.set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => {
      if (listInflight.get(key) === run) listInflight.delete(key);
    });
  listInflight.set(key, run);
  return run;
}

export async function listGoodsWatch(token: string, spreadsheetId: string): Promise<GoodsWatchItem[]> {
  return (await listWorkBoard(token, spreadsheetId)).items;
}

const WORK_BOARD_TABS = [
  TAB,
  TAB_NAMES.workChecklist,
  TAB_NAMES.workEvents,
  TAB_NAMES.workStatuses,
  RECEIPTS_TAB,
] as const;

async function persistWorkBoardWrite(spreadsheetId: string, work: () => Promise<void>): Promise<void> {
  if (!isDbConfigured()) {
    await work();
    return;
  }
  await withSheetMutationLock(spreadsheetId, work);
}

async function healLoadedTab(
  token: string,
  spreadsheetId: string,
  tab: string,
  headers: readonly string[],
  rows: string[][],
  persist: boolean,
): Promise<{ rows: string[][]; dirty: boolean }> {
  const plan = planSchemaHeaderWrite(rows, headers);
  if (!plan) return { rows, dirty: false };
  if (!persist) {
    if (plan.kind === "full") return { rows: plan.values, dirty: true };
    return { rows, dirty: true };
  }
  if (plan.kind === "full") {
    await writeRanges(token, spreadsheetId, [{
      range: `${quotedSheet(tab)}!A1`,
      values: plan.values,
    }]);
    return { rows: plan.values, dirty: true };
  }
  await writeRanges(token, spreadsheetId, [{
    range: `${quotedSheet(tab)}!A1:${columnLetter(Math.max((rows[0]?.length ?? 1) - 1, 0))}1`,
    values: [rows[0] ?? []],
  }]);
  return { rows, dirty: true };
}

async function assembleWorkBoard(
  token: string,
  spreadsheetId: string,
  persist: boolean,
): Promise<{ board: WorkBoard; needsPersist: boolean }> {
  await ensureWorkbookTabs(token, spreadsheetId, [...WORK_BOARD_TABS]);
  const [grids, documents] = await Promise.all([
    batchRead(token, spreadsheetId, [...WORK_BOARD_TABS, TAB_NAMES.quotes]),
    readIssuedSalesDocumentsCatalog(token, spreadsheetId),
  ]);
  const watchHeal = await healLoadedTab(token, spreadsheetId, TAB, GOODS_WATCH_HEADERS, grids.get(TAB) ?? [], persist);
  const checklistHeal = await healLoadedTab(token, spreadsheetId, TAB_NAMES.workChecklist, WORK_CHECKLIST_HEADERS, grids.get(TAB_NAMES.workChecklist) ?? [], persist);
  const eventHeal = await healLoadedTab(token, spreadsheetId, TAB_NAMES.workEvents, WORK_EVENT_HEADERS, grids.get(TAB_NAMES.workEvents) ?? [], persist);
  const statusHeal = await healLoadedTab(token, spreadsheetId, TAB_NAMES.workStatuses, WORK_STATUS_HEADERS, grids.get(TAB_NAMES.workStatuses) ?? [], persist);
  let receiptRows = grids.get(RECEIPTS_TAB) ?? [];
  let receiptDirty = false;
  if (receiptRows.length === 0 || !receiptRows[0]?.some((value) => value.trim())) {
    receiptRows = headerRowsForSchema(PO_RECEIPT_HEADERS);
    receiptDirty = true;
    if (persist) await appendTabValues(token, spreadsheetId, RECEIPTS_TAB, receiptRows);
  }
  const watchRows = watchHeal.rows;
  const checklistRows = checklistHeal.rows;
  const eventRows = eventHeal.rows;
  const statusRows = statusHeal.rows;
  const quoteRows = grids.get(TAB_NAMES.quotes) ?? [];
  const parsedStatuses = parseStatuses(statusRows);
  const statuses = parsedStatuses.length > 0
    ? parsedStatuses
    : persist
      ? await seedStatuses(token, spreadsheetId, statusRows)
      : DEFAULT_WORK_STATUSES;
  const issuedIds = new Set(documents.map((doc) => (doc.doc_id ?? doc.sales_doc_id ?? "").trim()).filter(Boolean));
  const quoteHeader = quoteRows[0] ?? [];
  const quoteIdCol = quoteHeader.indexOf("doc_id");
  const capturedIds = new Set(quoteRows.slice(1).map((row) => cell(row, quoteIdCol)).filter(Boolean));

  const header = watchRows[0] ?? [];
  const items: GoodsWatchItem[] = [];
  const seenPo = new Set<string>();
  const seenIds = new Set<string>();
  const migrated: string[][] = [watchRows[0] ?? [...GOODS_WATCH_HEADERS]];
  let dirty = false;

  for (const row of watchRows.slice(1)) {
    const next = row.slice();
    while (next.length < header.length) next.push("");
    const id = cell(next, header.indexOf("watch_id"));
    if (id && seenIds.has(id)) continue;
    if (id) seenIds.add(id);
    const source = cell(next, header.indexOf("source"));
    const po = cell(next, header.indexOf("po_record_id"));
    if (po && (source === "po" || cell(next, header.indexOf("doc_kind")) === "po")) {
      if (seenPo.has(po)) continue;
      seenPo.add(po);
    }
    if (!cell(next, header.indexOf("status_id"))) {
      const col = header.indexOf("status_id");
      if (col >= 0) {
        next[col] = "todo";
        dirty = true;
      }
    }
    if (source === "po" && po && !cell(next, header.indexOf("doc_id"))) {
      const kindCol = header.indexOf("doc_kind");
      const idCol = header.indexOf("doc_id");
      if (kindCol >= 0) next[kindCol] = "po";
      if (idCol >= 0) next[idCol] = po;
      dirty = true;
    }
    migrated.push(next);
    const item = toItem(header, next);
    if (!item) continue;
    if (item.docId && (item.source === "issued" || item.source === "po" || item.docKind)) {
      if (!issuedIds.has(item.docId) && item.source !== "captured" && item.source !== "manual") item.docMissing = true;
    }
    if (item.source === "captured" && item.docId && !capturedIds.has(item.docId)) item.docMissing = true;
    items.push(item);
  }

  for (const doc of documents) {
    if (doc.doc_kind !== "po") continue;
    const poRecordId = doc.doc_id?.trim() || doc.sales_doc_id?.trim();
    if (!poRecordId || seenPo.has(poRecordId)) continue;
    const followUpDate = normalizeFlexibleDate(doc.due_date ?? "") || normalizeFlexibleDate(doc.doc_date ?? "");
    if (!followUpDate) continue;
    seenPo.add(poRecordId);
    const id = `auto-po:${createHash("sha256").update(poRecordId).digest("hex")}`;
    const driveFileId = driveFileIdFromUrl(doc.drive_url ?? "") ?? "";
    const created = cellsFor(GOODS_WATCH_HEADERS, {
      watch_id: id,
      title: doc.doc_number?.trim() || poRecordId,
      supplier_name: doc.counterparty_name?.trim() ?? "",
      po_record_id: poRecordId,
      follow_up_date: followUpDate,
      created_by: "",
      source: "po",
      created_at: new Date().toISOString(),
      status_id: "todo",
      doc_kind: "po",
      doc_id: poRecordId,
      doc_number: doc.doc_number?.trim() || poRecordId,
      drive_file_id: driveFileId,
    });
    migrated.push(created);
    dirty = true;
    const item = toItem([...GOODS_WATCH_HEADERS], created);
    if (item) items.push(item);
  }

  if (dirty && persist) {
    await rewriteTabRows(token, spreadsheetId, TAB, migrated);
  }

  const checklist = parseChecklist(checklistRows);
  const events = [...parseEvents(eventRows), ...receiptEventsForWatch(receiptRows, items)];
  return {
    board: { items, checklist, events, statuses },
    needsPersist: dirty || receiptDirty || parsedStatuses.length === 0
      || watchHeal.dirty || checklistHeal.dirty || eventHeal.dirty || statusHeal.dirty,
  };
}

async function loadWorkBoard(token: string, spreadsheetId: string): Promise<WorkBoard> {
  const preview = await assembleWorkBoard(token, spreadsheetId, false);
  if (!preview.needsPersist) return preview.board;
  let board = preview.board;
  await persistWorkBoardWrite(spreadsheetId, async () => {
    board = (await assembleWorkBoard(token, spreadsheetId, true)).board;
  });
  return board;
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
    statusId?: string;
    projectTitle?: string;
    docKind?: string;
    docId?: string;
    docNumber?: string;
    driveFileId?: string;
    detail?: string;
  },
): Promise<void> {
  dropGoodsWatchListCache(token, spreadsheetId);
  const rows = await ensureTab(token, spreadsheetId);
  const header = rows[0] ?? [];
  if (rows.slice(1).some((row) => cell(row, header.indexOf("watch_id")) === input.id)) return;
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
      status_id: input.statusId?.trim() || "todo",
      project_title: input.projectTitle?.trim() ?? "",
      doc_kind: input.docKind?.trim() ?? (input.source === "po" ? "po" : ""),
      doc_id: input.docId?.trim() || input.poRecordId,
      doc_number: input.docNumber?.trim() || input.title,
      drive_file_id: input.driveFileId?.trim() ?? "",
      doc_missing: "",
      detail: input.detail?.trim() ?? "",
    }),
  ]);
  dropGoodsWatchListCache(token, spreadsheetId);
}

async function writeWatchRow(
  token: string,
  spreadsheetId: string,
  watchId: string,
  patch: Record<string, string>,
): Promise<boolean> {
  const rows = await ensureTab(token, spreadsheetId);
  const header = rows[0] ?? [];
  const idCol = header.indexOf("watch_id");
  const rowIndex = rows.findIndex((row, index) => index > 0 && cell(row, idCol) === watchId);
  if (rowIndex < 0) return false;
  const next = rows[rowIndex].slice();
  while (next.length < header.length) next.push("");
  for (const [name, value] of Object.entries(patch)) {
    const col = header.indexOf(name);
    if (col >= 0) next[col] = value;
  }
  await writeRanges(token, spreadsheetId, [{
    range: `${quotedSheet(TAB)}!A${rowIndex + 1}:${columnLetter(next.length - 1)}${rowIndex + 1}`,
    values: [next],
  }]);
  dropGoodsWatchListCache(token, spreadsheetId);
  return true;
}

export async function updateGoodsWatchDate(
  token: string,
  spreadsheetId: string,
  watchId: string,
  followUpDate: string,
  createdBy: string,
): Promise<boolean> {
  dropGoodsWatchListCache(token, spreadsheetId);
  const updated = await writeWatchRow(token, spreadsheetId, watchId, { follow_up_date: followUpDate });
  if (updated) return true;
  if (watchId.startsWith("auto-po:")) {
    const item = (await listGoodsWatch(token, spreadsheetId)).find((entry) => entry.id === watchId);
    if (!item) return false;
    await addGoodsWatch(token, spreadsheetId, createdBy, { ...item, followUpDate });
    return true;
  }
  return false;
}

export async function updateWorkItem(
  token: string,
  spreadsheetId: string,
  watchId: string,
  patch: { followUpDate?: string; statusId?: string; projectTitle?: string; title?: string },
): Promise<boolean> {
  const next: Record<string, string> = {};
  if (patch.followUpDate != null) next.follow_up_date = patch.followUpDate;
  if (patch.statusId != null) next.status_id = patch.statusId;
  if (patch.projectTitle != null) next.project_title = patch.projectTitle;
  if (patch.title != null) next.title = patch.title;
  dropGoodsWatchListCache(token, spreadsheetId);
  if (await writeWatchRow(token, spreadsheetId, watchId, next)) return true;
  if (!watchId.startsWith("auto-po:")) return false;
  const item = (await listGoodsWatch(token, spreadsheetId)).find((entry) => entry.id === watchId);
  if (!item) return false;
  await addGoodsWatch(token, spreadsheetId, "", {
    ...item,
    followUpDate: patch.followUpDate ?? item.followUpDate,
    statusId: patch.statusId ?? item.statusId,
    projectTitle: patch.projectTitle ?? item.projectTitle,
    title: patch.title ?? item.title,
  });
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
  await rewriteTabRows(token, spreadsheetId, TAB, values);
  dropGoodsWatchListCache(token, spreadsheetId);
  return true;
}

/** เมื่อลบเอกสาร ให้ถอนการผูกแต่เก็บการ์ดงาน */
export async function unlinkWorkItemsForDocs(
  token: string,
  spreadsheetId: string,
  docIds: string[],
): Promise<void> {
  const wanted = new Set(docIds.map((id) => id.trim()).filter(Boolean));
  if (wanted.size === 0) return;
  dropGoodsWatchListCache(token, spreadsheetId);
  const rows = await ensureTab(token, spreadsheetId);
  const header = rows[0] ?? [];
  const docCol = header.indexOf("doc_id");
  const poCol = header.indexOf("po_record_id");
  const missingCol = header.indexOf("doc_missing");
  if (missingCol < 0) return;
  let changed = false;
  const next = rows.map((row, index) => {
    if (index === 0) return row;
    const docId = cell(row, docCol);
    const poId = cell(row, poCol);
    if (!wanted.has(docId) && !wanted.has(poId)) return row;
    const copy = row.slice();
    while (copy.length <= missingCol) copy.push("");
    copy[missingCol] = "true";
    changed = true;
    return copy;
  });
  if (!changed) return;
  await rewriteTabRows(token, spreadsheetId, TAB, next);
  dropGoodsWatchListCache(token, spreadsheetId);
}

export async function purgeGoodsWatchPoRecords(
  token: string,
  spreadsheetId: string,
  poRecordIds: string[],
): Promise<void> {
  await unlinkWorkItemsForDocs(token, spreadsheetId, poRecordIds);
}

export async function addWorkChecklistItem(
  token: string,
  spreadsheetId: string,
  input: { id: string; watchId: string; title: string; dueDate: string },
): Promise<void> {
  dropGoodsWatchListCache(token, spreadsheetId);
  const rows = await ensureSchemaTab(token, spreadsheetId, TAB_NAMES.workChecklist, WORK_CHECKLIST_HEADERS);
  if (rows.slice(1).some((row) => cell(row, (rows[0] ?? []).indexOf("item_id")) === input.id)) return;
  await appendTabValues(token, spreadsheetId, TAB_NAMES.workChecklist, [cellsFor(WORK_CHECKLIST_HEADERS, {
    item_id: input.id,
    watch_id: input.watchId,
    title: input.title,
    due_date: input.dueDate,
    done: "",
    sort: String(rows.length),
    created_at: new Date().toISOString(),
  })]);
  dropGoodsWatchListCache(token, spreadsheetId);
}

export async function updateWorkChecklistItem(
  token: string,
  spreadsheetId: string,
  itemId: string,
  patch: { title?: string; dueDate?: string; done?: boolean },
): Promise<boolean> {
  dropGoodsWatchListCache(token, spreadsheetId);
  const rows = await ensureSchemaTab(token, spreadsheetId, TAB_NAMES.workChecklist, WORK_CHECKLIST_HEADERS);
  const header = rows[0] ?? [];
  const rowIndex = rows.findIndex((row, index) => index > 0 && cell(row, header.indexOf("item_id")) === itemId);
  if (rowIndex < 0) return false;
  const next = rows[rowIndex].slice();
  while (next.length < header.length) next.push("");
  if (patch.title != null) next[header.indexOf("title")] = patch.title;
  if (patch.dueDate != null) next[header.indexOf("due_date")] = patch.dueDate;
  if (patch.done != null) next[header.indexOf("done")] = patch.done ? "true" : "";
  await writeRanges(token, spreadsheetId, [{
    range: `${quotedSheet(TAB_NAMES.workChecklist)}!A${rowIndex + 1}:${columnLetter(next.length - 1)}${rowIndex + 1}`,
    values: [next],
  }]);
  dropGoodsWatchListCache(token, spreadsheetId);
  return true;
}

export async function removeWorkChecklistItem(token: string, spreadsheetId: string, itemId: string): Promise<boolean> {
  dropGoodsWatchListCache(token, spreadsheetId);
  const rows = await ensureSchemaTab(token, spreadsheetId, TAB_NAMES.workChecklist, WORK_CHECKLIST_HEADERS);
  const header = rows[0] ?? [];
  const kept = rows.filter((row, index) => index === 0 || cell(row, header.indexOf("item_id")) !== itemId);
  if (kept.length === rows.length) return false;
  const width = Math.max(header.length, 1);
  const values = kept.map((row) => row.slice());
  while (values.length < rows.length) values.push(Array.from({ length: width }, () => ""));
  await rewriteTabRows(token, spreadsheetId, TAB_NAMES.workChecklist, values);
  dropGoodsWatchListCache(token, spreadsheetId);
  return true;
}

export async function addWorkEvent(
  token: string,
  spreadsheetId: string,
  createdBy: string,
  input: { id: string; watchId: string; eventDate: string; note: string },
): Promise<void> {
  dropGoodsWatchListCache(token, spreadsheetId);
  const rows = await ensureSchemaTab(token, spreadsheetId, TAB_NAMES.workEvents, WORK_EVENT_HEADERS);
  if (rows.slice(1).some((row) => cell(row, (rows[0] ?? []).indexOf("event_id")) === input.id)) return;
  await appendTabValues(token, spreadsheetId, TAB_NAMES.workEvents, [cellsFor(WORK_EVENT_HEADERS, {
    event_id: input.id,
    watch_id: input.watchId,
    event_date: input.eventDate,
    note: input.note,
    created_by: createdBy,
    created_at: new Date().toISOString(),
  })]);
  dropGoodsWatchListCache(token, spreadsheetId);
}

export async function saveWorkStatuses(
  token: string,
  spreadsheetId: string,
  statuses: { id: string; label: string; isDone: boolean; tone?: string }[],
): Promise<void> {
  dropGoodsWatchListCache(token, spreadsheetId);
  await ensureSchemaTab(token, spreadsheetId, TAB_NAMES.workStatuses, WORK_STATUS_HEADERS);
  const values = [
    [...WORK_STATUS_HEADERS],
    ...statuses.map((status, index) => cellsFor(WORK_STATUS_HEADERS, {
      status_id: status.id,
      label: status.label,
      is_done: status.isDone ? "true" : "false",
      sort: String(index + 1),
      card_tone: normalizeWorkStatusCardTone(status.tone),
    })),
  ];
  await rewriteTabRows(token, spreadsheetId, TAB_NAMES.workStatuses, values);
  dropGoodsWatchListCache(token, spreadsheetId);
}
