import {
  ADDRESS_HEADERS,
  COUNTERPARTY_CUSTOMER,
  COUNTERPARTY_VENDOR,
  ISSUED_DOC_KINDS,
  SALES_DOC_HEADERS,
  SALES_DOC_LINE_HEADERS,
  TAB_NAMES,
  type IssuedDocKind,
} from "@/constants/sheets";
import {
  blankDocId,
  blankDocLineKey,
  normalizeBlankDocLineRecord,
  normalizeBlankDocRecord,
} from "@/lib/sheets/blank-doc-schema";
import {
  RETIRED_ISSUED_ENGLISH_DOC_TAB,
  RETIRED_ISSUED_ENGLISH_LINE_TAB,
  RETIRED_THAI_ISSUED_DOC_TAB,
  RETIRED_THAI_ISSUED_LINE_TAB,
  issuedDocLineTabTitle,
  issuedDocTabTitle,
} from "@/lib/sheets/issued-doc-tabs";
import type { IssuedSalesDocRecords } from "@/lib/sheets/build-issued-doc";
import { cellsFor, mergeExistingRow, type SyncRecords } from "@/lib/sheets/rows";
import { dedupeTabGrid } from "@/lib/sheets/sheet-dedupe";

export { repairAllGrids } from "@/lib/sheets/sheet-dedupe";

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

export type ApplyResult = { ok: true } | { ok: false; status: 400 | 403 };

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
    const cells = cellsFor(grid.headers, mergeAddressRow(current, merged));
    if (index >= 0) grid.rows[index] = cells;
    else grid.rows.push(cells);
  }
}

function mergeAddressRow(current: Record<string, string> | null, next: Record<string, string>) {
  const row = { ...current, ...next };
  const nextHasSplit = Object.keys(next).some((key) => key.endsWith("address_line1") && next[key]?.trim())
    || Object.keys(next).some((key) => key.endsWith("address_province") && next[key]?.trim());
  if (current && !nextHasSplit) {
    for (const key of Object.keys(current)) {
      if (key.includes("address_") && !row[key]) row[key] = current[key] ?? "";
    }
  }
  return row;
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
  if (existing && (existing.created_by ?? "").trim() !== createdBy) return { ok: false, status: 403 };

  const mergeSupplierRow = (record: Record<string, string>): Record<string, string> => {
    const previous = suppliers.rows
      .map((row) => rowObject(suppliers.headers, row))
      .find((row) => row.supplier_id === record.supplier_id);
    const supplier = { ...record };
    if (previous) {
      const keepAddress = !ADDRESS_HEADERS.some((key) => supplier[key]?.trim());
      for (const key of ["tax_id", "phone", "email", "website", "note", "supplier_name", ...ADDRESS_HEADERS]) {
        if (!keepAddress && (ADDRESS_HEADERS as readonly string[]).includes(key)) continue;
        if (!supplier[key]?.trim() && previous[key]?.trim()) supplier[key] = previous[key] ?? "";
      }
    }
    return supplier;
  };

  const supplier = mergeSupplierRow(records.supplier);
  const extraSuppliers = (records.extraSuppliers ?? []).map(mergeSupplierRow);

  const docId = records.quote.doc_id ?? "";
  const keep = new Set(records.lines.map((line) => line.item_row_id));
  const payments = records.payments ?? [];
  const keepAccounts = new Set(payments.map((payment) => payment.account_row_id));

  upsert(quotes, [records.quote], (row) => row.doc_id ?? "");
  for (const row of [supplier, ...extraSuppliers]) {
    if (row.supplier_name?.trim()) upsert(suppliers, [row], (r) => r.supplier_id ?? "");
  }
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
  const keepAddress = !ADDRESS_HEADERS.some((key) => next[key]?.trim());
  for (const field of fields) {
    if (!keepAddress && (ADDRESS_HEADERS as readonly string[]).includes(field)) continue;
    if (!next[field]?.trim() && previous[field]?.trim()) next[field] = previous[field] ?? "";
  }
  if (!next.created_at?.trim() && previous.created_at?.trim()) next.created_at = previous.created_at;
  return next;
}

function mergeBlankDocFromTab(
  grids: Record<string, TabGrid>,
  fromTitle: string,
  targetTitle: string,
  lineLevel: boolean,
): void {
  const from = grids[fromTitle];
  if (!from?.rows.length) return;
  const headers = lineLevel ? SALES_DOC_LINE_HEADERS : SALES_DOC_HEADERS;
  const target = grids[targetTitle] ?? { headers: [...headers], rows: [] };
  grids[targetTitle] = target;
  const normalize = lineLevel ? normalizeBlankDocLineRecord : normalizeBlankDocRecord;
  const rows = from.rows.map((cells) => normalize(rowObject(from.headers, cells)));
  const key = lineLevel
    ? (entry: Record<string, string>) => blankDocLineKey(entry)
    : (entry: Record<string, string>) => blankDocId(entry);
  upsert(target, rows, key);
  from.rows = [];
}

/** ย้ายจากแท็บชื่อเก่า (ไทย / issued_* / อื่น) → {kind}_documents */
export function migrateRetiredBlankDocTabs(grids: Record<string, TabGrid>): void {
  for (const kind of ISSUED_DOC_KINDS) {
    const docTab = issuedDocTabTitle(kind)!;
    const lineTab = issuedDocLineTabTitle(kind)!;
    for (const from of [
      RETIRED_THAI_ISSUED_DOC_TAB[kind as IssuedDocKind],
      RETIRED_ISSUED_ENGLISH_DOC_TAB[kind as IssuedDocKind],
    ]) {
      mergeBlankDocFromTab(grids, from, docTab, false);
    }
    for (const from of [
      RETIRED_THAI_ISSUED_LINE_TAB[kind as IssuedDocKind],
      RETIRED_ISSUED_ENGLISH_LINE_TAB[kind as IssuedDocKind],
    ]) {
      mergeBlankDocFromTab(grids, from, lineTab, true);
    }
  }
}

/** ย้ายแถวจาก sales_documents เดิมไปแท็บตาม doc_kind */
export function migrateLegacyIssuedSalesTabs(grids: Record<string, TabGrid>): void {
  const legacyDocs = grids[TAB_NAMES.salesDocs];
  const legacyLines = grids[TAB_NAMES.salesDocLines];
  if (!legacyDocs?.rows.length) return;
  for (const raw of legacyDocs.rows.map((cells) => rowObject(legacyDocs.headers, cells))) {
    const row = normalizeBlankDocRecord(raw);
    const kind = (row.doc_kind ?? "").trim();
    const docTab = issuedDocTabTitle(kind);
    const lineTab = issuedDocLineTabTitle(kind);
    if (!docTab || !lineTab) continue;
    const docGrid = grids[docTab] ?? { headers: [...SALES_DOC_HEADERS], rows: [] };
    const lineGrid = grids[lineTab] ?? { headers: [...SALES_DOC_LINE_HEADERS], rows: [] };
    grids[docTab] = docGrid;
    grids[lineTab] = lineGrid;
    upsert(docGrid, [row], (entry) => blankDocId(entry));
    const docId = blankDocId(row);
    const matched = (legacyLines?.rows ?? [])
      .map((cells) => normalizeBlankDocLineRecord(rowObject(legacyLines?.headers ?? [], cells)))
      .filter((line) => blankDocId(line) === docId);
    if (matched.length > 0) {
      upsert(lineGrid, matched, (entry) => blankDocLineKey(entry));
    }
  }
  legacyDocs.rows = [];
  if (legacyLines) legacyLines.rows = [];
}

export function applyIssuedSalesDoc(
  grids: Record<string, TabGrid>,
  records: IssuedSalesDocRecords,
  createdBy: string,
): ApplyResult {
  migrateRetiredBlankDocTabs(grids);
  migrateLegacyIssuedSalesTabs(grids);
  const kind = (records.document.doc_kind ?? "").trim();
  const docTab = issuedDocTabTitle(kind);
  const lineTab = issuedDocLineTabTitle(kind);
  if (!docTab || !lineTab) return { ok: false, status: 400 };
  const salesDocs = grids[docTab] ?? { headers: [], rows: [] };
  const salesLines = grids[lineTab] ?? { headers: [], rows: [] };
  const suppliers = grids[TAB_NAMES.suppliers] ?? { headers: [], rows: [] };
  const customers = grids[TAB_NAMES.customers] ?? { headers: [], rows: [] };
  grids[docTab] = salesDocs;
  grids[lineTab] = salesLines;
  grids[TAB_NAMES.suppliers] = suppliers;
  grids[TAB_NAMES.customers] = customers;

  const docId = blankDocId(records.document);
  const existing = salesDocs.rows
    .map((row) => normalizeBlankDocRecord(rowObject(salesDocs.headers, row)))
    .find((row) => blankDocId(row) === docId);
  if (existing && (existing.created_by ?? "").trim() !== createdBy) return { ok: false, status: 403 };

  upsert(salesDocs, [records.document], (row) => blankDocId(row));
  const keep = new Set(records.lines.map((line) => (line.item_row_id ?? line.line_id ?? "").trim()));
  upsert(salesLines, records.lines, (row) => blankDocLineKey(row));
  removeRows(salesLines, (row) => {
    const object = normalizeBlankDocLineRecord(row);
    return blankDocId(object) === docId && !keep.has((object.item_row_id ?? "").trim());
  });

  const partyFields = ["tax_id", "phone", "email", "website", "note", ...ADDRESS_HEADERS] as const;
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

export type RemoveIssuedDocResult =
  | { ok: true; removed: true }
  | { ok: false; status: 403 | 404; error: string };

/** ลบหัวใบ + รายการออกจากแท็บ issued (ตาม doc_id หรือเลขที่ใบ) */
export function removeIssuedSalesDoc(
  grids: Record<string, TabGrid>,
  options: { docId?: string; docNumber?: string; kind?: string; createdBy: string },
): RemoveIssuedDocResult {
  migrateRetiredBlankDocTabs(grids);
  migrateLegacyIssuedSalesTabs(grids);
  const docId = options.docId?.trim() ?? "";
  const docNumber = options.docNumber?.trim() ?? "";
  if (!docId && !docNumber) return { ok: false, status: 404, error: "ไม่พบเอกสาร" };

  const kinds = options.kind?.trim()
    ? ([options.kind.trim()] as IssuedDocKind[])
    : ISSUED_DOC_KINDS;

  for (const kind of kinds) {
    if (!ISSUED_DOC_KINDS.includes(kind)) continue;
    const docTab = issuedDocTabTitle(kind);
    const lineTab = issuedDocLineTabTitle(kind);
    if (!docTab || !lineTab) continue;
    const salesDocs = grids[docTab];
    if (!salesDocs?.headers.length) continue;

    const hit = salesDocs.rows.find((row) => {
      const record = normalizeBlankDocRecord(rowObject(salesDocs.headers, row));
      if (docId && blankDocId(record) === docId) return true;
      return Boolean(docNumber && (record.doc_number ?? "").trim() === docNumber);
    });
    if (!hit) continue;

    const record = normalizeBlankDocRecord(rowObject(salesDocs.headers, hit));
    const owner = (record.created_by ?? "").trim();
    if (owner !== options.createdBy) {
      return { ok: false, status: 403, error: "ไม่มีสิทธิ์ลบเอกสารนี้" };
    }
    const resolvedId = blankDocId(record);
    const salesLines = grids[lineTab];
    salesDocs.rows = salesDocs.rows.filter(
      (row) => blankDocId(normalizeBlankDocRecord(rowObject(salesDocs.headers, row))) !== resolvedId,
    );
    if (salesLines) removeRows(salesLines, (row) => blankDocId(row) === resolvedId);
    return { ok: true, removed: true };
  }
  return { ok: false, status: 404, error: "ไม่พบเอกสารในชีต" };
}

/** สำเนาหัวใบ รายการ และการซื้อที่ผูก PO ก่อนยกเลิก — ไม่แก้ grids */
export function snapshotIssuedCancel(
  grids: Record<string, TabGrid>,
  options: {
    docId?: string;
    docNumber?: string;
    kind?: string;
    purchaseId?: string;
    createdBy: string;
    fallbackDocId?: string;
  },
): SheetDeleteSnapshot {
  const tabs: SheetDeleteSnapshot["tabs"] = {};
  const docIds: string[] = [];
  const docId = options.docId?.trim() ?? "";
  const docNumber = options.docNumber?.trim() ?? "";
  const kinds = options.kind?.trim()
    ? ([options.kind.trim()] as IssuedDocKind[])
    : ISSUED_DOC_KINDS;

  if (docId || docNumber) {
    for (const kind of kinds) {
      if (!ISSUED_DOC_KINDS.includes(kind)) continue;
      const docTab = issuedDocTabTitle(kind);
      const lineTab = issuedDocLineTabTitle(kind);
      if (!docTab || !lineTab) continue;
      const salesDocs = grids[docTab];
      if (!salesDocs?.headers.length) continue;
      const hit = salesDocs.rows.find((row) => {
        const record = normalizeBlankDocRecord(rowObject(salesDocs.headers, row));
        if (docId && blankDocId(record) === docId) return true;
        return Boolean(docNumber && (record.doc_number ?? "").trim() === docNumber);
      });
      if (!hit) continue;
      const record = normalizeBlankDocRecord(rowObject(salesDocs.headers, hit));
      const owner = (record.created_by ?? "").trim();
      if (owner !== options.createdBy) break;
      const resolvedId = blankDocId(record);
      tabs[docTab] = [record];
      const salesLines = grids[lineTab];
      if (salesLines?.headers.length) {
        const lines = salesLines.rows
          .map((row) => normalizeBlankDocLineRecord(rowObject(salesLines.headers, row)))
          .filter((row) => blankDocId(row) === resolvedId);
        if (lines.length > 0) tabs[lineTab] = lines;
      }
      if (resolvedId) docIds.push(resolvedId);
      break;
    }
  }

  const purchaseIds = new Set<string>();
  const purchaseId = options.purchaseId?.trim() ?? "";
  if (purchaseId) purchaseIds.add(purchaseId);
  const poNumber = options.kind === "po" ? docNumber : "";
  const purchases = grids[TAB_NAMES.purchases];
  if (purchases?.headers.length) {
    for (const row of purchases.rows) {
      const record = rowObject(purchases.headers, row);
      if ((record.created_by ?? "").trim() !== options.createdBy) continue;
      const id = (record.purchase_id ?? "").trim();
      if (!id) continue;
      const rowPo = (record.po_number ?? "").trim();
      if (purchaseIds.has(id) || (purchaseId && rowPo === purchaseId) || (poNumber && rowPo === poNumber)) {
        purchaseIds.add(id);
      }
    }
  }
  if (purchaseIds.size > 0 && purchases?.headers.length) {
    const headers = purchases.rows
      .map((row) => rowObject(purchases.headers, row))
      .filter((row) => purchaseIds.has((row.purchase_id ?? "").trim()));
    if (headers.length > 0) tabs[TAB_NAMES.purchases] = headers;
    const lines = grids[TAB_NAMES.purchaseLines];
    if (lines?.headers.length) {
      const lineRows = lines.rows
        .map((row) => rowObject(lines.headers, row))
        .filter((row) => purchaseIds.has((row.purchase_id ?? "").trim()));
      if (lineRows.length > 0) tabs[TAB_NAMES.purchaseLines] = lineRows;
    }
    for (const id of purchaseIds) {
      if (!docIds.includes(id)) docIds.push(id);
    }
  }

  if (docIds.length === 0) {
    const fallback = (options.fallbackDocId ?? "").trim();
    if (fallback) docIds.push(fallback);
  }
  return { docIds, tabs, purchaseFolderIds: [] };
}

export function mergeIssuedCancelSnapshot(
  base: SheetDeleteSnapshot,
  extra: SheetDeleteSnapshot,
): SheetDeleteSnapshot {
  const tabs = { ...base.tabs };
  for (const [tab, rows] of Object.entries(extra.tabs)) {
    if ((tabs[tab]?.length ?? 0) === 0 && rows.length > 0) tabs[tab] = rows;
  }
  return {
    docIds: [...new Set([...base.docIds, ...extra.docIds].filter(Boolean))],
    tabs,
    purchaseFolderIds: [],
  };
}

const SUPPLIER_MERGE_FIELDS = ["tax_id", "phone", "email", "website", "note", "supplier_name", ...ADDRESS_HEADERS] as const;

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
      const keepAddress = !ADDRESS_HEADERS.some((key) => merged[key]?.trim());
      for (const field of SUPPLIER_MERGE_FIELDS) {
        if (!keepAddress && (ADDRESS_HEADERS as readonly string[]).includes(field)) continue;
        if (!merged[field]?.trim() && previous[field]?.trim()) merged[field] = previous[field] ?? "";
      }
      if (!merged.created_at?.trim() && previous.created_at?.trim()) merged.created_at = previous.created_at;
    }
    upsert(suppliers, [merged], (row) => row.supplier_id ?? "");
  }
}

function companySheetRowKey(row: Record<string, string>): string {
  const id = (row.company_id ?? "").trim();
  if (id) return id;
  const tax = (row.tax_id ?? "").replace(/\D/g, "");
  const branch = `${(row.branch ?? "").trim()}|${(row.branch_code ?? "").trim()}`;
  if (tax.length === 13 && branch !== "|") return `tax:${tax}:${branch}`;
  const name = (row.company_name ?? "").trim().toLowerCase();
  return name && branch !== "|" ? `name:${name}:${branch}` : "";
}

function findCompanySheetRow(
  rows: Record<string, string>[],
  record: Record<string, string>,
): Record<string, string> | undefined {
  const id = record.company_id?.trim() ?? "";
  if (id) {
    const byId = rows.find((row) => (row.company_id ?? "").trim() === id);
    if (byId) return byId;
  }
  const name = (record.company_name ?? "").trim().toLowerCase();
  const tax = (record.tax_id ?? "").replace(/\D/g, "");
  const branch = `${(record.branch ?? "").trim()}|${(record.branch_code ?? "").trim()}`;
  if (branch === "|") return undefined;
  return rows.find((row) => {
    const rowBranch = `${(row.branch ?? "").trim()}|${(row.branch_code ?? "").trim()}`;
    if (rowBranch !== branch) return false;
    if (name && (row.company_name ?? "").trim().toLowerCase() === name) return true;
    if (tax.length === 13 && (row.tax_id ?? "").replace(/\D/g, "") === tax) return true;
    return false;
  });
}

export function dedupeCompaniesGrid(companies: TabGrid, preferIds?: Set<string>): number {
  return dedupeTabGrid(companies, TAB_NAMES.companies, preferIds);
}

export function repairCompaniesGrid(grids: Record<string, TabGrid>): number {
  const companies = grids[TAB_NAMES.companies];
  if (!companies || companies.headers.length === 0) return 0;
  return dedupeCompaniesGrid(companies);
}

function dedupeCompanySheetRows(companies: TabGrid, incoming: Record<string, string>[]): void {
  if (incoming.length === 0) return;
  const preferIds = new Set(incoming.map((row) => row.company_id?.trim()).filter(Boolean));
  dedupeCompaniesGrid(companies, preferIds);
}

export function applyCompanies(grids: Record<string, TabGrid>, records: Record<string, string>[]): void {
  const companies = grids[TAB_NAMES.companies] ?? { headers: [], rows: [] };
  grids[TAB_NAMES.companies] = companies;
  if (companies.headers.length === 0) return;
  for (let rowIndex = 0; rowIndex < records.length; rowIndex += 1) {
    const record = records[rowIndex]!;
    const key = record.company_id?.trim() ?? "";
    if (!key) continue;
    const existingRows = companies.rows.map((row) => rowObject(companies.headers, row));
    const previous = findCompanySheetRow(existingRows, record);
    const previousIndex = previous
      ? existingRows.findIndex((row) => row === previous)
      : existingRows.findIndex((row) => (row.company_id ?? "").trim() === key);
    const merged = { ...record };
    if (previous) {
      const keepAddress = !ADDRESS_HEADERS.some((key) => merged[key]?.trim());
      for (const field of ["tax_id", "phone", "email", "website", "note", "company_name", ...ADDRESS_HEADERS] as const) {
        if (!keepAddress && (ADDRESS_HEADERS as readonly string[]).includes(field)) continue;
        if (!merged[field]?.trim() && previous[field]?.trim()) merged[field] = previous[field] ?? "";
      }
      if (!merged.created_at?.trim() && previous.created_at?.trim()) merged.created_at = previous.created_at;
    }
    if (previousIndex >= 0) {
      const current = existingRows[previousIndex] ?? {};
      const cells = cellsFor(companies.headers, mergeAddressRow(current, merged));
      companies.rows[previousIndex] = cells;
      continue;
    }
    upsert(companies, [merged], companySheetRowKey);
  }
  dedupeCompanySheetRows(companies, records);
}

/** ชีตต้องตรงรายการในแอปเท่านั้น — ใช้หลังลบบริษัทหรือ push ทั้งหมด */
export function replaceCompanies(grids: Record<string, TabGrid>, records: Record<string, string>[]): void {
  const companies = grids[TAB_NAMES.companies] ?? { headers: [], rows: [] };
  grids[TAB_NAMES.companies] = companies;
  if (companies.headers.length === 0) return;
  companies.rows = [];
  if (records.length === 0) return;
  applyCompanies(grids, records);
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

function issuedCounterparties(sheets: Record<string, string[][]>): { id: string; name: string }[] {
  const parties: { id: string; name: string }[] = [];
  for (const kind of ISSUED_DOC_KINDS) {
    const tab = issuedDocTabTitle(kind);
    if (!tab) continue;
    for (const item of sheetRows(sheets[tab] ?? [])) {
      const record = normalizeBlankDocRecord(item.row);
      const id = record.counterparty_id?.trim() ?? "";
      const name = compactName(record.counterparty_name);
      if (id || name) parties.push({ id, name });
    }
  }
  return parties;
}

/** Row indexes (0-based, header is 0) to delete so a doc leaves no quote, line, price, bank, or unused party row. */
export function planOwnedRemoval(
  sheets: Record<string, string[][]>,
  docIds: string[],
  createdBy: string,
): { removed: number; indexes: Record<string, number[]>; purchaseFolderUrls: string[] } {
  const wanted = new Set(docIds.filter(Boolean));
  const quotes = sheetRows(sheets[TAB_NAMES.quotes]);
  const owned = quotes.filter((item) => wanted.has(item.row.doc_id ?? "") && item.row.created_by === createdBy);
  const allowed = new Set(owned.map((item) => item.row.doc_id ?? "").filter(Boolean));
  if (allowed.size === 0) return { removed: 0, indexes: {}, purchaseFolderUrls: [] };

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
  const usedPartyIds = new Set(remaining.map((item) => item.row.supplier_id?.trim() ?? "").filter(Boolean));
  const usedPartyNames = new Set(
    remaining.flatMap((item) => {
      const names = [compactName(item.row.supplier_name), compactName(item.row.customer_name)];
      return names.filter(Boolean);
    }),
  );
  for (const party of issuedCounterparties(sheets)) {
    if (party.id) usedPartyIds.add(party.id);
    if (party.name) usedPartyNames.add(party.name);
  }
  const removedCustomerNames = new Set<string>();
  for (const item of owned) {
    const name = compactName(item.row.customer_name);
    if (name) removedCustomerNames.add(name);
  }
  const dropSupplier = (row: Record<string, string>) => {
    const id = row.supplier_id?.trim() ?? "";
    const name = compactName(row.supplier_name);
    return (
      (id !== "" && supplierIds.has(id) && !usedPartyIds.has(id)) ||
      (name !== "" && supplierNames.has(name) && !usedPartyNames.has(name))
    );
  };
  const dropCustomer = (row: Record<string, string>) => {
    const id = row.customer_id?.trim() ?? "";
    const name = compactName(row.customer_name);
    return (
      (id !== "" && supplierIds.has(id) && !usedPartyIds.has(id)) ||
      (name !== "" && removedCustomerNames.has(name) && !usedPartyNames.has(name))
    );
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
  for (const item of sheetRows(sheets[TAB_NAMES.customers])) if (dropCustomer(item.row)) add(TAB_NAMES.customers, item.index);
  const purchaseIds = new Set<string>();
  const poNumbers = new Set<string>();
  const purchaseFolderUrls: string[] = [];
  for (const item of sheetRows(sheets[TAB_NAMES.purchases])) {
    if ((item.row.created_by ?? "") !== createdBy) continue;
    if (!allowed.has((item.row.source_doc_id ?? "").trim())) continue;
    add(TAB_NAMES.purchases, item.index);
    const purchaseId = (item.row.purchase_id ?? "").trim();
    if (purchaseId) purchaseIds.add(purchaseId);
    const poNumber = (item.row.po_number ?? "").trim();
    if (poNumber) poNumbers.add(poNumber);
    const folderUrl = (item.row.folder_url ?? "").trim();
    if (folderUrl) purchaseFolderUrls.push(folderUrl);
  }
  for (const item of sheetRows(sheets[TAB_NAMES.purchaseLines])) {
    const purchaseId = (item.row.purchase_id ?? "").trim();
    if (purchaseIds.has(purchaseId)) add(TAB_NAMES.purchaseLines, item.index);
  }
  const poDocTab = issuedDocTabTitle("po");
  const poLineTab = issuedDocLineTabTitle("po");
  const removedPoDocIds = new Set<string>();
  if (poDocTab && poNumbers.size > 0) {
    for (const item of sheetRows(sheets[poDocTab] ?? [])) {
      const record = normalizeBlankDocRecord(item.row);
      if ((record.created_by ?? "").trim() !== createdBy) continue;
      if (!poNumbers.has((record.doc_number ?? "").trim())) continue;
      add(poDocTab, item.index);
      const id = blankDocId(record);
      if (id) removedPoDocIds.add(id);
    }
  }
  if (poLineTab && removedPoDocIds.size > 0) {
    for (const item of sheetRows(sheets[poLineTab] ?? [])) {
      if (removedPoDocIds.has(blankDocId(normalizeBlankDocLineRecord(item.row)))) {
        add(poLineTab, item.index);
      }
    }
  }
  for (const tab of Object.keys(indexes)) indexes[tab] = [...new Set(indexes[tab])].sort((left, right) => right - left);
  return { removed: allowed.size, indexes, purchaseFolderUrls };
}

export type SheetDeleteSnapshot = {
  docIds: string[];
  tabs: Record<string, Record<string, string>[]>;
  purchaseFolderIds: string[];
};

/** คีย์กันแถวซ้ำตอนกู้คืน — บรรทัดต้องไม่ใช้แค่ doc_id / purchase_id */
export function restoredSheetRowKey(tab: string, record: Record<string, string>): string {
  if (tab === TAB_NAMES.purchaseLines) {
    const purchaseId = (record.purchase_id ?? "").trim();
    const lineId = (record.line_id ?? record.source_item_row_id ?? "").trim();
    return purchaseId && lineId ? `${purchaseId}:${lineId}` : purchaseId;
  }
  if (tab === TAB_NAMES.purchases) return (record.purchase_id ?? "").trim();
  const docId = (record.doc_id ?? record.sales_doc_id ?? "").trim();
  const itemRowId = (record.item_row_id ?? "").trim();
  return itemRowId && docId ? `${docId}:${itemRowId}` : docId;
}

/** Row objects captured before delete — keyed by tab title. */
export function snapshotRowsForDeletion(
  sheets: Record<string, string[][]>,
  indexes: Record<string, number[]>,
): SheetDeleteSnapshot["tabs"] {
  const captured: Record<string, Record<string, string>[]> = {};
  for (const [tab, list] of Object.entries(indexes)) {
    const grid = sheets[tab] ?? [];
    const headers = grid[0] ?? [];
    if (!headers.length) continue;
    const rows: Record<string, string>[] = [];
    for (const rowIndex of list) {
      const raw = grid[rowIndex];
      if (!raw) continue;
      rows.push(Object.fromEntries(headers.map((header, column) => [header, raw[column] ?? ""])));
    }
    if (rows.length > 0) captured[tab] = rows;
  }
  return captured;
}

export function cloneGrids(grids: Record<string, TabGrid>): Record<string, TabGrid> {
  return Object.fromEntries(
    Object.entries(grids).map(([title, grid]) => [
      title,
      { headers: [...grid.headers], rows: grid.rows.map((row) => [...row]) },
    ]),
  );
}
