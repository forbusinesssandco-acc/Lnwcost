import { TAB_NAMES } from "@/constants/sheets";
import { cellsFor, mergeExistingRow, type SyncRecords } from "@/lib/sheets/rows";

export interface TabGrid {
  headers: string[];
  rows: string[][];
}

export interface TabFlush {
  tab: string;
  values: string[][] | null;
  deleteStart: number | null;
  deleteEnd: number | null;
}

export type ApplyResult = { ok: true } | { ok: false; status: 403 };

function rowObject(headers: string[], row: string[]): Record<string, string> {
  return Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]));
}

function cell(row: string[], index: number): string {
  return row[index] ?? "";
}

export function sameRows(left: string[][], right: string[][]): boolean {
  if (left.length !== right.length) return false;
  for (let rowIndex = 0; rowIndex < left.length; rowIndex += 1) {
    const a = left[rowIndex] ?? [];
    const b = right[rowIndex] ?? [];
    const width = Math.max(a.length, b.length);
    for (let column = 0; column < width; column += 1) {
      if (cell(a, column) !== cell(b, column)) return false;
    }
  }
  return true;
}

function upsert(grid: TabGrid, records: Record<string, string>[], keyOf: (row: Record<string, string>) => string): void {
  for (const record of records) {
    const key = keyOf(record);
    const index = grid.rows.findIndex((row) => keyOf(rowObject(grid.headers, row)) === key);
    const current = index >= 0 ? rowObject(grid.headers, grid.rows[index] ?? []) : null;
    const merged = mergeExistingRow(current, record);
    const cells = cellsFor(grid.headers, { ...(current ?? {}), ...merged });
    if (index >= 0) grid.rows[index] = cells;
    else grid.rows.push(cells);
  }
}

function removeRows(grid: TabGrid, shouldDelete: (row: Record<string, string>) => boolean): void {
  grid.rows = grid.rows.filter((row) => !shouldDelete(rowObject(grid.headers, row)));
}

export function applyDocument(
  grids: Record<string, TabGrid>,
  records: SyncRecords,
  createdBy: string,
): ApplyResult {
  const quotes = grids[TAB_NAMES.quotes] ?? { headers: [], rows: [] };
  const suppliers = grids[TAB_NAMES.suppliers] ?? { headers: [], rows: [] };
  const lines = grids[TAB_NAMES.lines] ?? { headers: [], rows: [] };
  const history = grids[TAB_NAMES.history] ?? { headers: [], rows: [] };
  const banks = grids[TAB_NAMES.banks] ?? { headers: [], rows: [] };
  grids[TAB_NAMES.quotes] = quotes;
  grids[TAB_NAMES.suppliers] = suppliers;
  grids[TAB_NAMES.lines] = lines;
  grids[TAB_NAMES.history] = history;
  grids[TAB_NAMES.banks] = banks;

  const existing = quotes.rows
    .map((row) => rowObject(quotes.headers, row))
    .find((row) => row.doc_id === records.quote.doc_id);
  if (existing?.created_by && existing.created_by !== createdBy) return { ok: false, status: 403 };

  const previousSupplier = suppliers.rows
    .map((row) => rowObject(suppliers.headers, row))
    .find((row) => row.supplier_id === records.supplier.supplier_id);
  const supplier = { ...records.supplier };
  if (previousSupplier) {
    for (const key of ["tax_id", "address", "phone", "email", "website", "note", "supplier_name"]) {
      if (!supplier[key]?.trim() && previousSupplier[key]?.trim()) supplier[key] = previousSupplier[key] ?? "";
    }
  }

  const docId = records.quote.doc_id ?? "";
  const keep = new Set(records.lines.map((line) => line.item_row_id));
  const payments = records.payments ?? [];
  const keepAccounts = new Set(payments.map((payment) => payment.account_row_id));

  upsert(quotes, [records.quote], (row) => row.doc_id ?? "");
  upsert(suppliers, [supplier], (row) => row.supplier_id ?? "");
  upsert(lines, records.lines, (row) => `${row.doc_id ?? ""}:${row.item_row_id ?? ""}`);
  upsert(history, records.history, (row) => row.history_id ?? "");
  upsert(banks, payments, (row) => `${row.doc_id ?? ""}:${row.account_row_id ?? ""}`);
  removeRows(lines, (row) => row.doc_id === docId && !keep.has(row.item_row_id ?? ""));
  removeRows(history, (row) => row.doc_id === docId && !keep.has(row.item_row_id ?? ""));
  removeRows(banks, (row) => row.doc_id === docId && !keepAccounts.has(row.account_row_id ?? ""));
  return { ok: true };
}

/** Rewrite the data block, then drop leftover rows at the bottom. One write plus one delete per tab. */
export function planTabFlush(tab: string, before: string[][], after: string[][]): TabFlush | null {
  if (sameRows(before, after)) return null;
  const flush: TabFlush = {
    tab,
    values: after.length > 0 ? after : null,
    deleteStart: null,
    deleteEnd: null,
  };
  if (before.length > after.length) {
    flush.deleteStart = after.length + 1;
    flush.deleteEnd = before.length + 1;
  }
  return flush;
}

export function cloneGrids(grids: Record<string, TabGrid>): Record<string, TabGrid> {
  return Object.fromEntries(
    Object.entries(grids).map(([title, grid]) => [
      title,
      { headers: [...grid.headers], rows: grid.rows.map((row) => [...row]) },
    ]),
  );
}
