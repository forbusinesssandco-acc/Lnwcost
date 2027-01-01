import { headerRowsForSchema, planSchemaHeaderWrite, sheetDataRowOffset } from "@/lib/sheets/sheet-header-rows";
import { requiredTabsInDisplayOrder } from "@/constants/sheet-labels";
import {
  COMPANY_HEADERS,
  ISSUED_DOC_KINDS,
  REQUIRED_TABS,
  SALES_DOC_HEADERS,
  SALES_DOC_LINE_HEADERS,
  TAB_NAMES,
} from "@/constants/sheets";
import { alignBlankDocGridToSchema } from "@/lib/sheets/blank-doc-schema";
import { canonicalHeadersForTabTitle, reorderTabGrid } from "@/lib/sheets/reorder-tab-columns";
import { writeTabGridClearingWidth } from "@/lib/sheets/write-tab-grid";
import {
  RETIRED_ISSUED_ENGLISH_DOC_TAB,
  RETIRED_ISSUED_ENGLISH_LINE_TAB,
  RETIRED_THAI_ISSUED_DOC_TAB,
  RETIRED_THAI_ISSUED_LINE_TAB,
  allIssuedSyncTabTitles,
  allRetiredBlankDocTabTitles,
  issuedDocLineTabTitle,
  issuedDocTabTitle,
} from "@/lib/sheets/issued-doc-tabs";
import { appendMissingHeaders, conflictSheetTitles, gridsMatchAppSchema, planSheetHeal, workbookCellsAreEmpty } from "@/lib/sheets/heal";
import { applyIssuedSalesDoc, cloneGrids, planTabFlush, sameRows, type TabGrid } from "@/lib/sheets/mutate";
import { migratePartyBranchGrids } from "@/lib/sheets/migrate-party-branch";
import type { IssuedSalesDocRecords } from "@/lib/sheets/build-issued-doc";
import {
  issuedDocKindLabel,
  issuedKindFromFolderWorkbookTitle,
  issuedKindSpreadsheetTitle,
  issuedKindWorkbookTitleCandidates,
} from "@/lib/po/issued-doc-labels";
import { sheetTableRows } from "@/lib/sheets/issued-sales-table";
import {
  DRIVE_V3 as DRIVE,
  KIND_SHEET_MARK,
  SHEET_MIME,
  listDriveSpreadsheetsByQuery,
  SHEETS_V4 as SHEETS,
  SheetsError,
  batchRead,
  columnLetter,
  googleFetch,
  quotedSheet,
  readValues,
  renameSpreadsheet,
  spreadsheetMeta,
  writeRanges,
} from "@/lib/sheets/google-sheets-client";

function gridMatrix(grid: TabGrid): string[][] {
  return [grid.headers, ...grid.rows];
}

function matricesMatch(left: string[][], right: string[][]): boolean {
  if (left.length !== right.length) return false;
  for (let row = 0; row < left.length; row += 1) {
    const a = left[row] ?? [];
    const b = right[row] ?? [];
    const width = Math.max(a.length, b.length);
    for (let column = 0; column < width; column += 1) {
      if ((a[column] ?? "") !== (b[column] ?? "")) return false;
    }
  }
  return true;
}

/** Write canonical header order so new schema columns stay analyzable by name and position. */
async function persistCanonicalWorkbookTabs(
  token: string,
  spreadsheetId: string,
  sheetValues: Map<string, string[][]>,
  grids: Record<string, TabGrid>,
): Promise<void> {
  for (const tab of REQUIRED_TABS) {
    const canonical = canonicalHeadersForTabTitle(tab.title);
    const grid = grids[tab.title];
    if (!canonical || !grid) continue;
    const next = reorderTabGrid(gridMatrix(grid), canonical);
    const existing = sheetValues.get(tab.title) ?? [];
    if (!next.changed && matricesMatch(existing, next.grid)) continue;
    await writeTabGridClearingWidth(token, spreadsheetId, tab.title, next.grid);
    grids[tab.title] = toGrid(next.grid, canonical);
    sheetValues.set(tab.title, next.grid);
  }
}

async function persistCanonicalKindTabs(
  token: string,
  spreadsheetId: string,
  docTitle: string,
  lineTitle: string,
): Promise<Map<string, string[][]>> {
  const values = await batchRead(token, spreadsheetId, [docTitle, lineTitle]);
  for (const [title, headers] of [
    [docTitle, SALES_DOC_HEADERS],
    [lineTitle, SALES_DOC_LINE_HEADERS],
  ] as const) {
    const current = values.get(title) ?? [];
    const next = reorderTabGrid(current, headers);
    if (!next.changed) continue;
    await writeTabGridClearingWidth(token, spreadsheetId, title, next.grid);
    values.set(title, next.grid);
  }
  return values;
}

export function toGrid(values: string[][], fallback: readonly string[]): TabGrid {
  const header = values[0];
  const headers = header && header.length > 0 ? header : [...fallback];
  const offset = values.length > 0 ? sheetDataRowOffset(values) : 1;
  const rows = values.length > offset ? values.slice(offset) : [];
  return { headers: [...headers], rows: rows.map((row) => [...row]) };
}

interface PreparedWorkbook {
  title: string;
  createdTabs: string[];
  addedHeaders: number;
  sheetIds: Map<string, number>;
  grids: Record<string, TabGrid>;
}

const prepareLocks = new Map<string, Promise<unknown>>();

function withPrepareLock<T>(spreadsheetId: string, work: () => Promise<T>): Promise<T> {
  const previous = prepareLocks.get(spreadsheetId) ?? Promise.resolve();
  const run = previous.catch(() => undefined).then(work);
  const tracked = run.finally(() => {
    if (prepareLocks.get(spreadsheetId) === tracked) prepareLocks.delete(spreadsheetId);
  });
  prepareLocks.set(spreadsheetId, tracked);
  return run;
}

export async function prepareWorkbook(
  token: string,
  spreadsheetId: string,
  adoptBlank = false,
): Promise<PreparedWorkbook> {
  return withPrepareLock(spreadsheetId, () => prepareWorkbookUnlocked(token, spreadsheetId, adoptBlank));
}

/** บันทึกบริษัทอ่านเฉพาะแท็บ companies เมื่อหัวคอลัมน์ครบ — ไม่ดึงแท็บเอกสารทั้งเล่ม */
export async function prepareCompaniesTab(
  token: string,
  spreadsheetId: string,
): Promise<PreparedWorkbook> {
  return withPrepareLock(spreadsheetId, async () => {
    const meta = await spreadsheetMeta(token, spreadsheetId);
    const sheet = meta.sheets.find((entry) => entry.title === TAB_NAMES.companies);
    if (sheet) {
      const values = await readValues(token, spreadsheetId, TAB_NAMES.companies);
      const grid = toGrid(values, COMPANY_HEADERS);
      if (COMPANY_HEADERS.every((header) => grid.headers.includes(header))) {
        return {
          title: meta.title,
          createdTabs: [],
          addedHeaders: 0,
          sheetIds: new Map(meta.sheets.map((entry) => [entry.title, entry.sheetId])),
          grids: { [TAB_NAMES.companies]: grid },
        };
      }
    }
    return prepareWorkbookUnlocked(token, spreadsheetId, true);
  });
}

async function adoptBlankWorkbook(
  token: string,
  spreadsheetId: string,
  title: string,
  oldSheetIds: number[],
): Promise<PreparedWorkbook> {
  const tabs = requiredTabsInDisplayOrder();
  const created = await googleFetch<{
    replies?: { addSheet?: { properties?: { sheetId?: number; title?: string } } }[];
  }>(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: tabs.map((tab) => ({ addSheet: { properties: { title: tab.title } } })),
    }),
  });
  const sheetIds = new Map<string, number>();
  for (const reply of created.replies ?? []) {
    const props = reply.addSheet?.properties;
    if (props?.title && props.sheetId != null) sheetIds.set(props.title, props.sheetId);
  }
  if (oldSheetIds.length > 0) {
    await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        requests: oldSheetIds.map((sheetId) => ({ deleteSheet: { sheetId } })),
      }),
    });
  }
  const writes = tabs.map((tab) => ({
    range: `${quotedSheet(tab.title)}!A1`,
    values: headerRowsForSchema(tab.headers),
  }));
  await writeRanges(token, spreadsheetId, writes);
  const grids: Record<string, TabGrid> = {};
  for (const tab of REQUIRED_TABS) {
    grids[tab.title] = toGrid(headerRowsForSchema(tab.headers), tab.headers);
  }
  return { title, createdTabs: tabs.map((tab) => tab.title), addedHeaders: 0, sheetIds, grids };
}

async function prepareWorkbookUnlocked(
  token: string,
  spreadsheetId: string,
  adoptBlank = false,
): Promise<PreparedWorkbook> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  let kindMark = await spreadsheetKindMark(token, spreadsheetId);
  if (!kindMark) {
    const fromTitle = issuedKindFromFolderWorkbookTitle(meta.title);
    if (fromTitle) {
      kindMark = fromTitle;
      await stampKindSpreadsheet(token, spreadsheetId, fromTitle);
    }
  }
  if (kindMark) {
    return prepareKindWorkbookUnlocked(token, spreadsheetId, kindMark);
  }
  const conflictIds = meta.sheets
    .filter((sheet) => conflictSheetTitles([sheet.title]).length > 0)
    .map((sheet) => sheet.sheetId);
  if (conflictIds.length > 0) {
    await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        requests: conflictIds.map((sheetId) => ({ deleteSheet: { sheetId } })),
      }),
    });
    meta.sheets = meta.sheets.filter((sheet) => !conflictIds.includes(sheet.sheetId));
  }
  const titles = meta.sheets.map((sheet) => sheet.title).filter(Boolean);
  const values = await batchRead(token, spreadsheetId, titles);
  const snapshots = titles.map((title) => ({ title, headers: values.get(title)?.[0] ?? [] }));
  if (adoptBlank && workbookCellsAreEmpty([...values.values()]) && !gridsMatchAppSchema(snapshots)) {
    return adoptBlankWorkbook(
      token,
      spreadsheetId,
      meta.title,
      meta.sheets.map((sheet) => sheet.sheetId),
    );
  }
  const plan = planSheetHeal(snapshots);
  if (plan.createTabs.length > 0) {
    const created = await googleFetch<{
      replies?: { addSheet?: { properties?: { sheetId?: number; title?: string } } }[];
    }>(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        requests: plan.createTabs.map((title) => ({ addSheet: { properties: { title } } })),
      }),
    });
    const raced: number[] = [];
    for (const reply of created.replies ?? []) {
      const props = reply.addSheet?.properties;
      if (!props?.title || props.sheetId == null) continue;
      if (conflictSheetTitles([props.title]).length > 0) {
        raced.push(props.sheetId);
        continue;
      }
      meta.sheets.push({ title: props.title, sheetId: props.sheetId });
    }
    if (raced.length > 0) {
      await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
        method: "POST",
        body: JSON.stringify({ requests: raced.map((sheetId) => ({ deleteSheet: { sheetId } })) }),
      });
      plan.createTabs = plan.createTabs.filter((title) => meta.sheets.some((sheet) => sheet.title === title));
    }
  }
  const writes: { range: string; values: string[][] }[] = [];
  for (const title of plan.createTabs) {
    const headers = REQUIRED_TABS.find((tab) => tab.title === title)?.headers ?? [];
    const headerBlock = headerRowsForSchema(headers);
    writes.push({ range: `${quotedSheet(title)}!A1`, values: headerBlock });
    values.set(title, headerBlock);
  }
  for (const append of plan.appendHeaders) {
    const rows = values.get(append.tab) ?? [];
    const existing = appendMissingHeaders(rows, append.headers);
    writes.push({ range: `${quotedSheet(append.tab)}!${columnLetter(existing)}1`, values: [append.headers] });
    values.set(append.tab, rows);
  }
  await writeRanges(token, spreadsheetId, writes);
  const grids: Record<string, TabGrid> = {};
  for (const tab of REQUIRED_TABS) {
    grids[tab.title] = toGrid(values.get(tab.title) ?? [], tab.headers);
  }
  for (const legacy of [
    { title: TAB_NAMES.salesDocs, headers: SALES_DOC_HEADERS },
    { title: TAB_NAMES.salesDocLines, headers: SALES_DOC_LINE_HEADERS },
    ...Object.values(RETIRED_THAI_ISSUED_DOC_TAB).map((title) => ({
      title,
      headers: SALES_DOC_HEADERS,
    })),
    ...Object.values(RETIRED_THAI_ISSUED_LINE_TAB).map((title) => ({
      title,
      headers: SALES_DOC_LINE_HEADERS,
    })),
    ...Object.values(RETIRED_ISSUED_ENGLISH_DOC_TAB).map((title) => ({
      title,
      headers: SALES_DOC_HEADERS,
    })),
    ...Object.values(RETIRED_ISSUED_ENGLISH_LINE_TAB).map((title) => ({
      title,
      headers: SALES_DOC_LINE_HEADERS,
    })),
  ] as const) {
    if (!titles.includes(legacy.title)) continue;
    grids[legacy.title] = toGrid(values.get(legacy.title) ?? [], [...legacy.headers]);
  }
  for (const title of allIssuedSyncTabTitles()) {
    const grid = grids[title];
    if (!grid) continue;
    grids[title] = alignBlankDocGridToSchema(grid, title.endsWith("_document_lines"));
  }
  const sheetIds = new Map(meta.sheets.map((sheet) => [sheet.title, sheet.sheetId]));
  migratePartyBranchGrids(grids);
  await persistCanonicalWorkbookTabs(token, spreadsheetId, values, grids);
  return {
    title: meta.title,
    createdTabs: plan.createTabs,
    addedHeaders: plan.appendHeaders.reduce((sum, item) => sum + item.headers.length, 0),
    sheetIds,
    grids,
  };
}

export function tableRows(values: string[][]): Record<string, string>[] {
  return sheetTableRows(values);
}

const SYNC_TABS = [
  TAB_NAMES.quotes,
  TAB_NAMES.suppliers,
  TAB_NAMES.companies,
  TAB_NAMES.lines,
  TAB_NAMES.history,
  TAB_NAMES.banks,
] as const;

export const ISSUED_SALES_SYNC_TABS = [
  ...allIssuedSyncTabTitles(),
  ...allRetiredBlankDocTabTitles(),
  TAB_NAMES.suppliers,
  TAB_NAMES.customers,
  TAB_NAMES.salesDocs,
  TAB_NAMES.salesDocLines,
] as const;

export const PURCHASE_TABS = [TAB_NAMES.purchases, TAB_NAMES.purchaseLines] as const;

export async function flushGrids(
  token: string,
  spreadsheetId: string,
  sheetIds: Map<string, number>,
  before: Record<string, TabGrid>,
  after: Record<string, TabGrid>,
  tabs: readonly string[] = SYNC_TABS,
): Promise<void> {
  const data: { range: string; values: string[][] }[] = [];
  const deletes: { deleteDimension: { range: { sheetId: number; dimension: "ROWS"; startIndex: number; endIndex: number } } }[] = [];
  for (const tab of tabs) {
    const plan = planTabFlush(tab, before[tab]?.rows ?? [], after[tab]?.rows ?? []);
    if (!plan) continue;
    if (plan.values) data.push({ range: `${quotedSheet(tab)}!A2`, values: plan.values });
    if (plan.deleteStart == null || plan.deleteEnd == null) continue;
    const sheetId = sheetIds.get(tab);
    if (sheetId == null) continue;
    deletes.push({
      deleteDimension: {
        range: { sheetId, dimension: "ROWS", startIndex: plan.deleteStart, endIndex: plan.deleteEnd },
      },
    });
  }
  await writeRanges(token, spreadsheetId, data);
  if (deletes.length === 0) return;
  await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests: deletes }),
  });
}

async function findMarkedKindSpreadsheet(token: string, kind: string): Promise<string | null> {
  const rows = await listKindMarkedSpreadsheetFiles(token, kind);
  return rows[0]?.id ?? null;
}

/** ชีตที่ประทับ lnwcostSheetKind ตรงชนิด — สำหรับเลือกปลายทาง mirror ครั้งเดียว */
export async function listKindMarkedSpreadsheetFiles(
  token: string,
  kind: string,
): Promise<{ id: string; title: string }[]> {
  const mark = kind.trim();
  if (!mark) return [];
  const params = new URLSearchParams({
    q: `appProperties has { key='${KIND_SHEET_MARK}' and value='${mark}' } and mimeType='${SHEET_MIME}' and trashed=false and 'me' in owners`,
    fields: "files(id,name)",
    pageSize: "20",
    spaces: "drive",
  });
  const found = await googleFetch<{ files?: { id?: string; name?: string }[] }>(
    token,
    `${DRIVE}?${params.toString()}`,
  );
  const seen = new Set<string>();
  const out: { id: string; title: string }[] = [];
  for (const file of found.files ?? []) {
    const id = file.id?.trim() ?? "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const title = file.name?.trim() || id;
    out.push({ id, title });
  }
  return out;
}

export type KindSpreadsheetPickCandidate = { id: string; title: string; trusted: boolean };

/** ผู้สมัครปลายทาง mirror — ไม่สแกนชีตทั้ง Drive */
export async function listKindSpreadsheetPickCandidates(
  token: string,
  kind: string,
  hintIds: string[] = [],
): Promise<KindSpreadsheetPickCandidate[]> {
  const mark = kind.trim();
  if (!mark) return [];
  const label = issuedDocKindLabel(mark);
  const [marked, byLabel, ...byExactTitles] = await Promise.all([
    listKindMarkedSpreadsheetFiles(token, mark),
    listDriveSpreadsheetsByQuery(
      token,
      `mimeType='${SHEET_MIME}' and trashed=false and 'me' in owners and name contains '${escapeDriveQueryLiteral(label)}'`,
    ),
    ...issuedKindWorkbookTitleCandidates(mark).map((title) =>
      listDriveSpreadsheetsByQuery(
        token,
        `mimeType='${SHEET_MIME}' and trashed=false and 'me' in owners and name='${escapeDriveQueryLiteral(title)}'`,
      ),
    ),
  ]);
  const exactIds = new Set(byExactTitles.flat().map((row) => row.id));
  const markedIds = new Set(marked.map((row) => row.id));
  const byId = new Map<string, KindSpreadsheetPickCandidate>();

  const add = (row: { id: string; title: string }, trusted: boolean) => {
    const id = row.id.trim();
    if (!id) return;
    const nextTrusted = trusted || markedIds.has(id) || exactIds.has(id);
    const prev = byId.get(id);
    if (prev && (prev.trusted || !nextTrusted)) return;
    byId.set(id, { id, title: row.title.trim() || id, trusted: nextTrusted });
  };

  for (const row of marked) add(row, true);
  for (const rows of byExactTitles) for (const row of rows) add(row, true);
  for (const row of byLabel) add(row, false);
  for (const id of hintIds) {
    const trimmed = id.trim();
    if (trimmed && !byId.has(trimmed)) {
      byId.set(trimmed, { id: trimmed, title: trimmed, trusted: false });
    }
  }

  const needTitle = [...byId.values()].filter((row) => row.title === row.id);
  if (needTitle.length > 0) {
    await Promise.all(
      needTitle.map(async (row) => {
        try {
          const meta = await googleFetch<{ name?: string }>(
            token,
            `${DRIVE}/${encodeURIComponent(row.id)}?fields=name`,
          );
          const title = meta.name?.trim();
          if (title) row.title = title;
        } catch {
          byId.delete(row.id);
        }
      }),
    );
  }

  return [...byId.values()];
}

function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

/** ชีตชนิดที่ประทับ lnwcostSheetKind — ค้นครั้งเดียว */
export async function listMarkedKindSpreadsheets(token: string): Promise<Map<string, string>> {
  const params = new URLSearchParams({
    q: `mimeType='${SHEET_MIME}' and trashed=false and 'me' in owners and (${ISSUED_DOC_KINDS.map((kind) => `appProperties has { key='${KIND_SHEET_MARK}' and value='${kind}' }`).join(" or ")})`,
    fields: "files(id,appProperties)",
    pageSize: "50",
    spaces: "drive",
  });
  const found = await googleFetch<{ files?: { id?: string; appProperties?: Record<string, string> }[] }>(
    token,
    `${DRIVE}?${params.toString()}`,
  );
  const byKind = new Map<string, string>();
  for (const file of found.files ?? []) {
    const id = file.id?.trim() ?? "";
    const kind = file.appProperties?.[KIND_SHEET_MARK]?.trim() ?? "";
    if (id && kind && !byKind.has(kind)) byKind.set(kind, id);
  }
  return byKind;
}

/** ชีตชนิดที่ประทับแล้วใช้แผนที่ชุดเดียว; ชนิดที่ยังไม่ประทับค่อยค้นตามชื่อ */
export async function resolveKindSpreadsheetId(
  token: string,
  kind: string,
  marked: Map<string, string>,
): Promise<string | null> {
  return marked.get(kind) ?? findKindSpreadsheet(token, kind);
}

export async function findKindSpreadsheet(token: string, kind: string): Promise<string | null> {
  const marked = await findMarkedKindSpreadsheet(token, kind);
  if (marked) return marked;
  for (const rawTitle of issuedKindWorkbookTitleCandidates(kind)) {
    const title = rawTitle.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const params = new URLSearchParams({
      q: `mimeType='${SHEET_MIME}' and name='${title}' and trashed=false and 'me' in owners`,
      fields: "files(id)",
      pageSize: "2",
      spaces: "drive",
    });
    const found = await googleFetch<{ files?: { id?: string }[] }>(token, `${DRIVE}?${params.toString()}`);
    const files = (found.files ?? []).filter((file) => file.id);
    if (files.length !== 1 || !files[0]?.id) continue;
    await stampKindSpreadsheet(token, files[0].id, kind);
    return files[0].id;
  }
  return null;
}

export async function stampKindSpreadsheet(token: string, spreadsheetId: string, kind: string): Promise<void> {
  await googleFetch(token, `${DRIVE}/${encodeURIComponent(spreadsheetId)}`, {
    method: "PATCH",
    body: JSON.stringify({ appProperties: { [KIND_SHEET_MARK]: kind } }),
  });
}

/** ติด lnwcostSheetKind บนชีตชนิดที่ค้นเจอจากชื่อ; คืนรายการที่ stamp หรือมีเครื่องหมายอยู่แล้ว */
export async function healKindSpreadsheetMarks(
  token: string,
): Promise<Array<{ kind: string; spreadsheetId: string; status: "stamped" | "already_marked" }>> {
  const out: Array<{ kind: string; spreadsheetId: string; status: "stamped" | "already_marked" }> = [];
  for (const kind of ISSUED_DOC_KINDS) {
    const marked = await findMarkedKindSpreadsheet(token, kind);
    if (marked) {
      out.push({ kind, spreadsheetId: marked, status: "already_marked" });
      continue;
    }
    const found = await findKindSpreadsheet(token, kind);
    if (found) out.push({ kind, spreadsheetId: found, status: "stamped" });
  }
  return out;
}

async function spreadsheetKindMark(token: string, spreadsheetId: string): Promise<string | null> {
  const meta = await googleFetch<{ appProperties?: Record<string, string> }>(
    token,
    `${DRIVE}/${encodeURIComponent(spreadsheetId)}?fields=appProperties`,
  ).catch(() => null);
  return meta?.appProperties?.[KIND_SHEET_MARK]?.trim() || null;
}

async function pruneKindSpreadsheetTabs(
  token: string,
  spreadsheetId: string,
  docTitle: string,
  lineTitle: string,
): Promise<void> {
  const keep = new Set([docTitle, lineTitle]);
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const extras = meta.sheets.filter((sheet) => !keep.has(sheet.title)).map((sheet) => sheet.sheetId);
  if (extras.length === 0) return;
  await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests: extras.map((sheetId) => ({ deleteSheet: { sheetId } })) }),
  });
}

export async function prepareKindWorkbookUnlocked(
  token: string,
  spreadsheetId: string,
  kind: string,
): Promise<PreparedWorkbook> {
  const docTitle = issuedDocTabTitle(kind);
  const lineTitle = issuedDocLineTabTitle(kind);
  if (!docTitle || !lineTitle) throw new SheetsError(400);
  const sheetIds = await ensureKindTabs(token, spreadsheetId, docTitle, lineTitle);
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const values = await persistCanonicalKindTabs(token, spreadsheetId, docTitle, lineTitle);
  const grids: Record<string, TabGrid> = {
    [docTitle]: toGrid(values.get(docTitle) ?? [], SALES_DOC_HEADERS),
    [lineTitle]: toGrid(values.get(lineTitle) ?? [], SALES_DOC_LINE_HEADERS),
  };
  return {
    title: meta.title,
    createdTabs: [],
    addedHeaders: 0,
    sheetIds,
    grids,
  };
}

export async function createIssuedKindSpreadsheet(token: string, kind: string): Promise<string> {
  const docTitle = issuedDocTabTitle(kind);
  const lineTitle = issuedDocLineTabTitle(kind);
  if (!docTitle || !lineTitle) throw new SheetsError(400);
  const created = await googleFetch<{ spreadsheetId?: string }>(token, SHEETS, {
    method: "POST",
    body: JSON.stringify({
      properties: { title: issuedKindSpreadsheetTitle(kind) },
      sheets: [{ properties: { title: docTitle } }, { properties: { title: lineTitle } }],
    }),
  });
  if (!created.spreadsheetId) throw new SheetsError(502);
  await writeRanges(token, created.spreadsheetId, [
    { range: `${quotedSheet(docTitle)}!A1`, values: headerRowsForSchema(SALES_DOC_HEADERS) },
    { range: `${quotedSheet(lineTitle)}!A1`, values: headerRowsForSchema(SALES_DOC_LINE_HEADERS) },
  ]);
  await stampKindSpreadsheet(token, created.spreadsheetId, kind);
  return created.spreadsheetId;
}

export async function ensureKindTabs(
  token: string,
  spreadsheetId: string,
  docTitle: string,
  lineTitle: string,
): Promise<Map<string, number>> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const missing = [docTitle, lineTitle].filter((title) => !meta.sheets.some((sheet) => sheet.title === title));
  if (missing.length > 0) {
    const created = await googleFetch<{
      replies?: { addSheet?: { properties?: { sheetId?: number; title?: string } } }[];
    }>(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        requests: missing.map((title) => ({ addSheet: { properties: { title } } })),
      }),
    });
    for (const reply of created.replies ?? []) {
      const props = reply.addSheet?.properties;
      if (props?.title && props.sheetId != null) meta.sheets.push({ title: props.title, sheetId: props.sheetId });
    }
  }
  const values = await batchRead(token, spreadsheetId, [docTitle, lineTitle]);
  const writes: { range: string; values: string[][] }[] = [];
  for (const [title, headers] of [
    [docTitle, SALES_DOC_HEADERS],
    [lineTitle, SALES_DOC_LINE_HEADERS],
  ] as const) {
    const rows = values.get(title) ?? [];
    const plan = planSchemaHeaderWrite(rows, headers);
    if (!plan) continue;
    if (plan.kind === "full") {
      writes.push({ range: `${quotedSheet(title)}!A1`, values: plan.values });
      continue;
    }
    writes.push({
      range: `${quotedSheet(title)}!${columnLetter(plan.start)}1`,
      values: [plan.missing],
    });
  }
  await writeRanges(token, spreadsheetId, writes);
  await pruneKindSpreadsheetTabs(token, spreadsheetId, docTitle, lineTitle);
  const trimmedMeta = await spreadsheetMeta(token, spreadsheetId);
  return new Map(trimmedMeta.sheets.map((sheet) => [sheet.title, sheet.sheetId]));
}

export async function writeIssuedKindRows(
  token: string,
  spreadsheetId: string,
  records: IssuedSalesDocRecords,
  createdBy: string,
): Promise<void> {
  const kind = (records.document.doc_kind ?? "").trim();
  const docTitle = issuedDocTabTitle(kind);
  const lineTitle = issuedDocLineTabTitle(kind);
  if (!docTitle || !lineTitle) throw new SheetsError(400);
  const wantTitle = issuedKindSpreadsheetTitle(kind);
  const workbookTitle = (await spreadsheetMeta(token, spreadsheetId)).title.trim();
  // ย้ายใน Drive ใช้รหัสไฟล์เดิม — เปลี่ยนชื่อได้; แปลงเฉพาะชื่อเก่าที่ตรงรูปแบบระบบ
  if (issuedKindWorkbookTitleCandidates(kind).includes(workbookTitle) && workbookTitle !== wantTitle) {
    await renameSpreadsheet(token, spreadsheetId, wantTitle);
  }
  const sheetIds = await ensureKindTabs(token, spreadsheetId, docTitle, lineTitle);
  const values = await persistCanonicalKindTabs(token, spreadsheetId, docTitle, lineTitle);
  const grids: Record<string, TabGrid> = {
    [docTitle]: toGrid(values.get(docTitle) ?? [], SALES_DOC_HEADERS),
    [lineTitle]: toGrid(values.get(lineTitle) ?? [], SALES_DOC_LINE_HEADERS),
  };
  const before = cloneGrids(grids);
  const applied = applyIssuedSalesDoc(grids, records, createdBy);
  if (!applied.ok) throw new SheetsError(applied.status);
  const tabs = [docTitle, lineTitle];
  if (tabs.every((tab) => sameRows(before[tab]?.rows ?? [], grids[tab]?.rows ?? []))) return;
  await flushGrids(token, spreadsheetId, sheetIds, before, grids, tabs);
}
