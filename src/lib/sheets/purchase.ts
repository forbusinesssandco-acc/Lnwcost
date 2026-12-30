import { formatDisplayDate } from "@/lib/dates";
import {
  PURCHASE_HEADERS,
  PURCHASE_LINE_HEADERS,
  PURCHASE_SCOPE_LINES,
  PURCHASE_SCOPE_WHOLE,
  TAB_NAMES,
} from "@/constants/sheets";
import { Decimal, money, tryDec } from "@/lib/money";
import type { TabGrid } from "@/lib/sheets/mutate";
import { storedBranchCode } from "@/lib/party-branch";
import { cellsFor } from "@/lib/sheets/rows";

const VAT_MULTIPLIER = new Decimal(107).div(100);

export type PurchaseApplyResult =
  | { ok: true; purchaseId: string; unchanged?: false; scope: string; lineCount: number }
  | { ok: true; purchaseId: string; unchanged: true; scope: string; lineCount: number }
  | { ok: false; status: 404 | 422; error: string };

function rowObject(headers: string[], row: string[]): Record<string, string> {
  return Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]));
}

function filled(headers: readonly string[], values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(headers.map((header) => [header, values[header] ?? ""]));
}

function text(value?: string): string {
  return (value ?? "").trim();
}

export function withPurchaseQty(line: Record<string, string>, qty: string): Record<string, string> {
  const q = Number.parseFloat(text(qty).replace(/,/g, ""));
  if (!Number.isFinite(q) || q <= 0) {
    return { ...line, original_qty: text(qty), line_amount: "0" };
  }
  const unit = Number.parseFloat(text(line.effective_unit_price).replace(/,/g, ""));
  const printed = Number.parseFloat(text(line.printed_unit_price).replace(/,/g, ""));
  const price = Number.isFinite(unit) ? unit : printed;
  const scaled =
    Number.isFinite(price) ? price * q : Number.parseFloat(text(line.line_amount).replace(/,/g, ""));
  const lineAmount = Number.isFinite(scaled) ? String(Math.round(scaled * 100) / 100) : text(line.line_amount);
  return { ...line, original_qty: String(q), line_amount: lineAmount };
}

function ensurePurchaseGrids(grids: Record<string, TabGrid>): {
  quotes: TabGrid;
  lineItems: TabGrid;
  purchases: TabGrid;
  purchaseLines: TabGrid;
} {
  const quotes = grids[TAB_NAMES.quotes] ?? { headers: [], rows: [] };
  const lineItems = grids[TAB_NAMES.lines] ?? { headers: [], rows: [] };
  const purchases = grids[TAB_NAMES.purchases] ?? { headers: [...PURCHASE_HEADERS], rows: [] };
  const purchaseLines = grids[TAB_NAMES.purchaseLines] ?? { headers: [...PURCHASE_LINE_HEADERS], rows: [] };
  grids[TAB_NAMES.purchases] = purchases;
  grids[TAB_NAMES.purchaseLines] = purchaseLines;
  if (purchases.headers.length === 0) purchases.headers = [...PURCHASE_HEADERS];
  if (purchaseLines.headers.length === 0) purchaseLines.headers = [...PURCHASE_LINE_HEADERS];
  return { quotes, lineItems, purchases, purchaseLines };
}

export function findWholeDocPurchase(
  purchases: TabGrid | undefined,
  sourceDocId: string,
  createdBy: string,
): Record<string, string> | null {
  if (!purchases || !sourceDocId) return null;
  for (const row of purchases.rows) {
    const item = rowObject(purchases.headers, row);
    if (
      item.source_doc_id === sourceDocId &&
      item.created_by === createdBy &&
      item.scope === PURCHASE_SCOPE_WHOLE
    ) {
      return item;
    }
  }
  return null;
}

export function listWholeDocPurchasedSourceIds(
  purchases: TabGrid | undefined,
  createdBy: string,
): string[] {
  if (!purchases) return [];
  const ids = new Set<string>();
  for (const row of purchases.rows) {
    const item = rowObject(purchases.headers, row);
    if (item.created_by !== createdBy || item.scope !== PURCHASE_SCOPE_WHOLE) continue;
    const docId = text(item.source_doc_id);
    if (docId) ids.add(docId);
  }
  return [...ids];
}

/** Item row ids already bought for a source doc by this user (any purchase scope). */
export function listPurchasedItemRowIds(
  purchaseLines: TabGrid | undefined,
  purchases: TabGrid | undefined,
  createdBy: string,
  sourceDocId?: string,
): string[] {
  if (!purchaseLines) return [];
  const ownedPurchases = new Set<string>();
  for (const row of purchases?.rows ?? []) {
    const item = rowObject(purchases?.headers ?? [], row);
    if (item.created_by !== createdBy) continue;
    const purchaseId = text(item.purchase_id);
    if (purchaseId) ownedPurchases.add(purchaseId);
  }
  const ids = new Set<string>();
  for (const row of purchaseLines.rows) {
    const item = rowObject(purchaseLines.headers, row);
    if (!ownedPurchases.has(text(item.purchase_id))) continue;
    if (sourceDocId && text(item.source_doc_id) !== sourceDocId) continue;
    const lineId = text(item.source_item_row_id);
    if (lineId) ids.add(lineId);
  }
  return [...ids];
}

export function listPurchasedLineKeys(
  purchaseLines: TabGrid | undefined,
  purchases: TabGrid | undefined,
  createdBy: string,
): string[] {
  if (!purchaseLines) return [];
  const ownedPurchases = new Set<string>();
  for (const row of purchases?.rows ?? []) {
    const item = rowObject(purchases?.headers ?? [], row);
    if (item.created_by !== createdBy) continue;
    const purchaseId = text(item.purchase_id);
    if (purchaseId) ownedPurchases.add(purchaseId);
  }
  const keys = new Set<string>();
  for (const row of purchaseLines.rows) {
    const item = rowObject(purchaseLines.headers, row);
    if (!ownedPurchases.has(text(item.purchase_id))) continue;
    const docId = text(item.source_doc_id);
    const lineId = text(item.source_item_row_id);
    if (docId && lineId) keys.add(`${docId}:${lineId}`);
  }
  return [...keys];
}

function parseAmount(value?: string): Decimal | null {
  const cleaned = text(value).replace(/,/g, "");
  if (!cleaned) return null;
  return tryDec(cleaned);
}

function quoteDocTotal(quote: Record<string, string>): string {
  return text(quote.calculated_total) || text(quote.stated_total) || text(quote.payment_amount);
}

function vatModeOf(quote: Record<string, string>): string {
  return text(quote.vat_mode).toLowerCase();
}

export function sumLineAmounts(lines: Record<string, string>[]): string {
  let total = new Decimal(0);
  let any = false;
  for (const line of lines) {
    const amount = parseAmount(line.line_amount);
    if (!amount) continue;
    total = total.plus(amount);
    any = true;
  }
  if (!any) return "";
  return money(total);
}

/** Line amounts follow the captured bill: exclusive is pre-VAT, inclusive already includes VAT. */
function purchaseTotal(options: {
  quote: Record<string, string>;
  lines: Record<string, string>[];
  scope: typeof PURCHASE_SCOPE_WHOLE | typeof PURCHASE_SCOPE_LINES;
  includeVat?: boolean;
  useDocTotal?: boolean;
}): string {
  const lineTotal = sumLineAmounts(options.lines);
  const docTotal = quoteDocTotal(options.quote);
  if (!options.includeVat) return lineTotal || docTotal;

  const mode = vatModeOf(options.quote);
  if (options.scope === PURCHASE_SCOPE_WHOLE && options.useDocTotal !== false) {
    const docAmount = parseAmount(docTotal);
    if (docAmount) return money(docAmount);
  }

  const linesAmount = parseAmount(lineTotal);
  if (linesAmount) {
    if (mode === "inclusive" || mode === "none") return money(linesAmount);
    return money(linesAmount.mul(VAT_MULTIPLIER));
  }

  const docAmount = parseAmount(docTotal);
  return docAmount ? money(docAmount) : docTotal;
}

export function buildPurchase(options: {
  purchaseId: string;
  createdBy: string;
  purchasedAt: string;
  now: string;
  quote: Record<string, string>;
  lines: Record<string, string>[];
  scope: typeof PURCHASE_SCOPE_WHOLE | typeof PURCHASE_SCOPE_LINES;
  poNumber?: string;
  folderUrl?: string;
  note?: string;
  includeVat?: boolean;
  /** Whole-doc buy at original qty: use the synced bill total instead of re-adding VAT. */
  useDocTotal?: boolean;
}): { purchase: Record<string, string>; lines: Record<string, string>[] } {
  const total = purchaseTotal(options);
  const purchase = filled(PURCHASE_HEADERS, {
    purchase_id: options.purchaseId,
    created_by: options.createdBy,
    purchased_at: formatDisplayDate(options.purchasedAt) || options.purchasedAt,
    source_doc_id: text(options.quote.doc_id),
    source_doc_number: text(options.quote.doc_number),
    supplier_id: text(options.quote.supplier_id),
    supplier_name: text(options.quote.supplier_name),
    supplier_branch: text(options.quote.seller_branch),
    supplier_branch_code: storedBranchCode(options.quote.seller_branch, options.quote.seller_branch_code),
    currency: text(options.quote.currency) || "THB",
    total,
    scope: options.scope,
    po_number: text(options.poNumber),
    folder_url: text(options.folderUrl),
    note: text(options.note),
    created_at: options.now,
  });
  const lines = options.lines.map((line, index) =>
    filled(PURCHASE_LINE_HEADERS, {
      purchase_id: options.purchaseId,
      line_id: text(line.item_row_id) || `line-${index + 1}`,
      source_doc_id: text(options.quote.doc_id),
      source_item_row_id: text(line.item_row_id),
      item_name: text(line.item_name),
      original_qty: text(line.original_qty),
      original_unit: text(line.original_unit),
      effective_unit_price: text(line.effective_unit_price) || text(line.printed_unit_price),
      line_amount: text(line.line_amount),
      match_key: text(line.match_key),
      sku: text(line.sku),
      spec: text(line.spec),
      created_at: options.now,
    }),
  );
  return { purchase, lines };
}

export function buildWholeDocPurchase(options: {
  purchaseId: string;
  createdBy: string;
  purchasedAt: string;
  now: string;
  quote: Record<string, string>;
  lines: Record<string, string>[];
  note?: string;
}): { purchase: Record<string, string>; lines: Record<string, string>[] } {
  return buildPurchase({ ...options, scope: PURCHASE_SCOPE_WHOLE });
}

function appendPurchase(
  purchases: TabGrid,
  purchaseLines: TabGrid,
  built: { purchase: Record<string, string>; lines: Record<string, string>[] },
): void {
  purchases.rows.push(cellsFor(purchases.headers, built.purchase));
  for (const line of built.lines) {
    purchaseLines.rows.push(cellsFor(purchaseLines.headers, line));
  }
}

/** Mutates purchase grids. itemRowIds omitted = whole doc; provided = selected lines only. */
export function applyPurchase(
  grids: Record<string, TabGrid>,
  options: {
    purchaseId: string;
    createdBy: string;
    purchasedAt: string;
    now: string;
    sourceDocId: string;
    itemRowIds?: string[] | null;
    qtyByItemRowId?: Record<string, string>;
    includeVat?: boolean;
    poNumber?: string;
    folderUrl?: string;
    note?: string;
  },
): PurchaseApplyResult {
  const { quotes, lineItems, purchases, purchaseLines } = ensurePurchaseGrids(grids);
  const sourceDocId = text(options.sourceDocId);
  if (!sourceDocId) return { ok: false, status: 422, error: "ไม่มีรหัสใบเสนอราคา" };

  const quote = quotes.rows
    .map((row) => rowObject(quotes.headers, row))
    .find((row) => row.doc_id === sourceDocId);
  if (!quote) return { ok: false, status: 404, error: "ไม่พบใบเสนอราคาในชีต บันทึกใบลงชีตก่อน" };

  const allLines = lineItems.rows
    .map((row) => rowObject(lineItems.headers, row))
    .filter((row) => row.doc_id === sourceDocId);
  if (allLines.length === 0) return { ok: false, status: 422, error: "ใบนี้ยังไม่มีรายการสินค้าในชีต" };

  const requestedIds = options.itemRowIds;
  const selectingLines = Array.isArray(requestedIds);

  if (!selectingLines) {
    const qtyOverrides = options.qtyByItemRowId ?? {};
    const hasQtyOverride = allLines.some((line) => qtyOverrides[text(line.item_row_id)]);
    const adjustedAll = allLines.map((line) => {
      const id = text(line.item_row_id);
      const override = qtyOverrides[id];
      return override ? withPurchaseQty(line, override) : line;
    });
    const built = buildPurchase({
      purchaseId: options.purchaseId,
      createdBy: options.createdBy,
      purchasedAt: options.purchasedAt,
      now: options.now,
      quote,
      lines: adjustedAll,
      scope: PURCHASE_SCOPE_WHOLE,
      poNumber: options.poNumber,
      folderUrl: options.folderUrl,
      note: options.note,
      includeVat: options.includeVat,
      useDocTotal: !hasQtyOverride,
    });
    appendPurchase(purchases, purchaseLines, built);
    return { ok: true, purchaseId: options.purchaseId, scope: PURCHASE_SCOPE_WHOLE, lineCount: allLines.length };
  }

  const wanted = new Set(requestedIds.map((id) => text(id)).filter(Boolean));
  if (wanted.size === 0) return { ok: false, status: 422, error: "เลือกรายการที่จะซื้ออย่างน้อยหนึ่งรายการ" };

  const selected = allLines.filter((line) => wanted.has(text(line.item_row_id)));
  if (selected.length === 0) return { ok: false, status: 422, error: "ไม่พบรายการที่เลือกในชีต" };
  if (selected.length !== wanted.size) {
    return { ok: false, status: 422, error: "บางรายการที่เลือกไม่อยู่ในใบนี้" };
  }

  const qtyOverrides = options.qtyByItemRowId ?? {};
  const hasQtyOverride = selected.some((line) => qtyOverrides[text(line.item_row_id)]);
  const scope =
    !hasQtyOverride && selected.length === allLines.length
      ? PURCHASE_SCOPE_WHOLE
      : PURCHASE_SCOPE_LINES;
  const adjustedSelected = selected.map((line) => {
    const id = text(line.item_row_id);
    const override = qtyOverrides[id];
    return override ? withPurchaseQty(line, override) : line;
  });
  const built = buildPurchase({
    purchaseId: options.purchaseId,
    createdBy: options.createdBy,
    purchasedAt: options.purchasedAt,
    now: options.now,
    quote,
    lines: adjustedSelected,
    scope,
    poNumber: options.poNumber,
    folderUrl: options.folderUrl,
    note: options.note,
    includeVat: options.includeVat,
    useDocTotal: scope === PURCHASE_SCOPE_WHOLE && !hasQtyOverride,
  });
  appendPurchase(purchases, purchaseLines, built);
  return { ok: true, purchaseId: options.purchaseId, scope, lineCount: selected.length };
}

export function applyWholeDocPurchase(
  grids: Record<string, TabGrid>,
  options: {
    purchaseId: string;
    createdBy: string;
    purchasedAt: string;
    now: string;
    sourceDocId: string;
    note?: string;
  },
): PurchaseApplyResult {
  return applyPurchase(grids, { ...options, itemRowIds: null });
}

export type PurchaseRevertResult =
  | { ok: true; lineCount: number }
  | { ok: false; status: 403 | 404; error: string };

/** Remove a purchase row and its purchase_lines by purchase_id (same user only). */
export function revertPurchase(
  grids: Record<string, TabGrid>,
  options: { purchaseId: string; createdBy: string },
): PurchaseRevertResult {
  const { purchases, purchaseLines } = ensurePurchaseGrids(grids);
  const purchaseId = text(options.purchaseId);
  if (!purchaseId) return { ok: false, status: 404, error: "ไม่พบการซื้อ" };

  const header = purchases.rows.find((row) => rowObject(purchases.headers, row).purchase_id === purchaseId);
  if (!header) return { ok: false, status: 404, error: "ไม่พบการซื้อในชีต" };
  const purchase = rowObject(purchases.headers, header);
  if (purchase.created_by !== options.createdBy) {
    return { ok: false, status: 403, error: "ไม่มีสิทธิ์ย้อนการซื้อนี้" };
  }

  purchases.rows = purchases.rows.filter((row) => rowObject(purchases.headers, row).purchase_id !== purchaseId);
  let lineCount = 0;
  purchaseLines.rows = purchaseLines.rows.filter((row) => {
    const item = rowObject(purchaseLines.headers, row);
    if (item.purchase_id === purchaseId) {
      lineCount += 1;
      return false;
    }
    return true;
  });
  return { ok: true, lineCount };
}

/** ย้อนการซื้อทุกแถวที่ผูกเลข PO เดียวกัน (ยกเลิกใบสั่งซื้อจากใบเสนอราคา) */
export function revertPurchasesByPoNumber(
  grids: Record<string, TabGrid>,
  options: { poNumber: string; createdBy: string },
): PurchaseRevertResult {
  const poNumber = text(options.poNumber);
  if (!poNumber) return { ok: false, status: 404, error: "ไม่พบการซื้อ" };
  const { purchases } = ensurePurchaseGrids(grids);
  const purchaseIds = purchases.rows
    .map((row) => rowObject(purchases.headers, row))
    .filter((row) => row.po_number === poNumber && row.created_by === options.createdBy)
    .map((row) => text(row.purchase_id))
    .filter(Boolean);
  if (purchaseIds.length === 0) return { ok: false, status: 404, error: "ไม่พบการซื้อในชีต" };
  let lineCount = 0;
  for (const purchaseId of purchaseIds) {
    const reverted = revertPurchase(grids, { purchaseId, createdBy: options.createdBy });
    if (!reverted.ok) {
      if (reverted.status === 403) return reverted;
      continue;
    }
    lineCount += reverted.lineCount;
  }
  return { ok: true, lineCount };
}

export function applySelectedLinesPurchase(
  grids: Record<string, TabGrid>,
  options: {
    purchaseId: string;
    createdBy: string;
    purchasedAt: string;
    now: string;
    sourceDocId: string;
    itemRowIds: string[];
    qtyByItemRowId?: Record<string, string>;
    note?: string;
  },
): PurchaseApplyResult {
  return applyPurchase(grids, options);
}
