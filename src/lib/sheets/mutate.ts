import { COUNTERPARTY_CUSTOMER, COUNTERPARTY_VENDOR, TAB_NAMES } from "@/constants/sheets";
import type { IssuedSalesDocRecords } from "@/lib/sheets/build-issued-doc";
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
  if (supplier.supplier_name?.trim()) upsert(suppliers, [supplier], (row) => row.supplier_id ?? "");
  upsert(lines, records.lines, (row) => `${row.doc_id ?? ""}:${row.item_row_id ?? ""}`);
  upsert(history, records.history, (row) => row.history_id ?? "");
  upsert(banks, payments, (row) => `${row.doc_id ?? ""}:${row.account_row_id ?? ""}`);
  removeRows(lines, (row) => row.doc_id === docId && !keep.has(row.item_row_id ?? ""));
  removeRows(history, (row) => row.doc_id === docId && !keep.has(row.item_row_id ?? ""));
  removeRows(banks, (row) => row.doc_id === docId && !keepAccounts.has(row.account_row_id ?? ""));
  return { ok: true };
}

function mergePartyFields(
  merged: Record<string, string>,
  previous: Record<string, string> | undefined,
  fields: readonly string[],
): Record<string, string> {
  if (!previous) return merged;
  const next = { ...merged };
  for (const field of fields) {
    if (!next[field]?.trim() && previous[field]?.trim()) next[field] = previous[field] ?? "";
  }
  if (!next.created_at?.trim() && previous.created_at?.trim()) next.created_at = previous.created_at;
  return next;
}

export function applyIssuedSalesDoc(
  grids: Record<string, TabGrid>,
  records: IssuedSalesDocRecords,
  createdBy: string,
): ApplyResult {
  const salesDocs = grids[TAB_NAMES.salesDocs] ?? { headers: [], rows: [] };
  const salesLines = grids[TAB_NAMES.salesDocLines] ?? { headers: [], rows: [] };
  const suppliers = grids[TAB_NAMES.suppliers] ?? { headers: [], rows: [] };
  const customers = grids[TAB_NAMES.customers] ?? { headers: [], rows: [] };
  grids[TAB_NAMES.salesDocs] = salesDocs;
  grids[TAB_NAMES.salesDocLines] = salesLines;
  grids[TAB_NAMES.suppliers] = suppliers;
  grids[TAB_NAMES.customers] = customers;

  const salesDocId = records.document.sales_doc_id ?? "";
  const existing = salesDocs.rows
    .map((row) => rowObject(salesDocs.headers, row))
    .find((row) => row.sales_doc_id === salesDocId);
  if (existing?.created_by && existing.created_by !== createdBy) return { ok: false, status: 403 };

  upsert(salesDocs, [records.document], (row) => row.sales_doc_id ?? "");
  const keep = new Set(records.lines.map((line) => line.line_id));
  upsert(salesLines, records.lines, (row) => `${row.sales_doc_id ?? ""}:${row.line_id ?? ""}`);
  removeRows(salesLines, (row) => row.sales_doc_id === salesDocId && !keep.has(row.line_id ?? ""));

  const partyFields = ["tax_id", "address", "phone", "email", "website", "note"] as const;
  if (records.counterpartyRole === COUNTERPARTY_VENDOR) {
    const id = records.counterparty.supplier_id?.trim() ?? "";
    if (id && records.counterparty.supplier_name?.trim()) {
      const previous = suppliers.rows
        .map((row) => rowObject(suppliers.headers, row))
        .find((row) => (row.supplier_id ?? "").trim() === id);
      const merged = mergePartyFields(records.counterparty, previous, partyFields);
      upsert(suppliers, [merged], (row) => row.supplier_id ?? "");
    }
  } else if (records.counterpartyRole === COUNTERPARTY_CUSTOMER) {
    const id = records.counterparty.customer_id?.trim() ?? "";
    if (id && records.counterparty.customer_name?.trim()) {
      const previous = customers.rows
        .map((row) => rowObject(customers.headers, row))
        .find((row) => (row.customer_id ?? "").trim() === id);
      const merged = mergePartyFields(records.counterparty, previous, [...partyFields, "customer_name"]);
      upsert(customers, [merged], (row) => row.customer_id ?? "");
    }
  }
  return { ok: true };
}

const SUPPLIER_MERGE_FIELDS = ["tax_id", "address", "phone", "email", "website", "note", "supplier_name"] as const;

export function applySupplierRecords(grids: Record<string, TabGrid>, records: Record<string, string>[]): void {
  const suppliers = grids[TAB_NAMES.suppliers] ?? { headers: [], rows: [] };
  grids[TAB_NAMES.suppliers] = suppliers;
  if (suppliers.headers.length === 0) return;
  const existingRows = suppliers.rows.map((row) => rowObject(suppliers.headers, row));
  for (const record of records) {
    const key = record.supplier_id?.trim() ?? "";
    if (!key || !record.supplier_name?.trim()) continue;
    const previous = existingRows.find((row) => (row.supplier_id ?? "").trim() === key);
    const merged = { ...record };
    if (previous) {
      for (const field of SUPPLIER_MERGE_FIELDS) {
        if (!merged[field]?.trim() && previous[field]?.trim()) merged[field] = previous[field] ?? "";
      }
      if (!merged.created_at?.trim() && previous.created_at?.trim()) merged.created_at = previous.created_at;
    }
    upsert(suppliers, [merged], (row) => row.supplier_id ?? "");
  }
}

export function applyCompanies(grids: Record<string, TabGrid>, records: Record<string, string>[]): void {
  const companies = grids[TAB_NAMES.companies] ?? { headers: [], rows: [] };
  grids[TAB_NAMES.companies] = companies;
  if (companies.headers.length === 0) return;
  const existingRows = companies.rows.map((row) => rowObject(companies.headers, row));
  for (const record of records) {
    const key = record.company_id?.trim() ?? "";
    if (!key) continue;
    const previous = existingRows.find((row) => (row.company_id ?? "").trim() === key);
    const merged = { ...record };
    if (previous) {
      for (const field of ["tax_id", "address", "phone", "email", "website", "note", "company_name"] as const) {
        if (!merged[field]?.trim() && previous[field]?.trim()) merged[field] = previous[field] ?? "";
      }
      if (!merged.created_at?.trim() && previous.created_at?.trim()) merged.created_at = previous.created_at;
    }
    upsert(companies, [merged], (row) => row.company_id ?? "");
  }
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

function sheetRows(grid: string[][] | undefined): { index: number; row: Record<string, string> }[] {
  const headers = grid?.[0] ?? [];
  return (grid ?? []).slice(1).map((row, index) => ({
    index: index + 1,
    row: Object.fromEntries(headers.map((header, column) => [header, row[column] ?? ""])),
  }));
}

function compactName(value: string | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Row indexes (0-based, header is 0) to delete so a doc leaves no quote, line, price, bank, or unused supplier. */
export function planOwnedRemoval(
  sheets: Record<string, string[][]>,
  docIds: string[],
  createdBy: string,
): { removed: number; indexes: Record<string, number[]> } {
  const wanted = new Set(docIds.filter(Boolean));
  const quotes = sheetRows(sheets[TAB_NAMES.quotes]);
  const owned = quotes.filter((item) => wanted.has(item.row.doc_id ?? "") && item.row.created_by === createdBy);
  const allowed = new Set(owned.map((item) => item.row.doc_id ?? "").filter(Boolean));
  if (allowed.size === 0) return { removed: 0, indexes: {} };

  const supplierIds = new Set<string>();
  const supplierNames = new Set<string>();
  const takeSupplier = (row: Record<string, string>) => {
    const id = row.supplier_id?.trim() ?? "";
    const name = compactName(row.supplier_name);
    if (id) supplierIds.add(id);
    if (name) supplierNames.add(name);
  };
  for (const item of owned) takeSupplier(item.row);
  const lines = sheetRows(sheets[TAB_NAMES.lines]);
  const history = sheetRows(sheets[TAB_NAMES.history]);
  for (const item of [...lines, ...history]) {
    if (allowed.has(item.row.doc_id ?? "")) takeSupplier(item.row);
  }

  const remaining = quotes.filter((item) => !allowed.has(item.row.doc_id ?? ""));
  const usedIds = new Set(remaining.map((item) => item.row.supplier_id?.trim() ?? "").filter(Boolean));
  const usedNames = new Set(remaining.map((item) => compactName(item.row.supplier_name)).filter(Boolean));
  const dropSupplier = (row: Record<string, string>) => {
    const id = row.supplier_id?.trim() ?? "";
    const name = compactName(row.supplier_name);
    return (id !== "" && supplierIds.has(id) && !usedIds.has(id)) || (name !== "" && supplierNames.has(name) && !usedNames.has(name));
  };
  const docGone = (row: Record<string, string>) => {
    const docId = row.doc_id?.trim() ?? "";
    if (allowed.has(docId)) return true;
    if (docId && remaining.some((item) => item.row.doc_id === docId)) return false;
    return dropSupplier(row);
  };

  const indexes: Record<string, number[]> = {};
  const add = (tab: string, index: number) => {
    const list = indexes[tab] ?? [];
    list.push(index);
    indexes[tab] = list;
  };
  for (const item of quotes) if (allowed.has(item.row.doc_id ?? "")) add(TAB_NAMES.quotes, item.index);
  for (const item of lines) if (docGone(item.row)) add(TAB_NAMES.lines, item.index);
  for (const item of history) if (docGone(item.row)) add(TAB_NAMES.history, item.index);
  for (const item of sheetRows(sheets[TAB_NAMES.banks])) if (allowed.has(item.row.doc_id ?? "")) add(TAB_NAMES.banks, item.index);
  for (const item of sheetRows(sheets[TAB_NAMES.suppliers])) if (dropSupplier(item.row)) add(TAB_NAMES.suppliers, item.index);
  const purchaseIds = new Set<string>();
  for (const item of sheetRows(sheets[TAB_NAMES.purchases])) {
    if ((item.row.created_by ?? "") !== createdBy) continue;
    if (!allowed.has((item.row.source_doc_id ?? "").trim())) continue;
    add(TAB_NAMES.purchases, item.index);
    const purchaseId = (item.row.purchase_id ?? "").trim();
    if (purchaseId) purchaseIds.add(purchaseId);
  }
  for (const item of sheetRows(sheets[TAB_NAMES.purchaseLines])) {
    const docId = (item.row.source_doc_id ?? "").trim();
    const purchaseId = (item.row.purchase_id ?? "").trim();
    if (purchaseIds.has(purchaseId)) add(TAB_NAMES.purchaseLines, item.index);
  }
  for (const tab of Object.keys(indexes)) indexes[tab] = [...new Set(indexes[tab])].sort((left, right) => right - left);
  return { removed: allowed.size, indexes };
}

export function cloneGrids(grids: Record<string, TabGrid>): Record<string, TabGrid> {
  return Object.fromEntries(
    Object.entries(grids).map(([title, grid]) => [
      title,
      { headers: [...grid.headers], rows: grid.rows.map((row) => [...row]) },
    ]),
  );
}
