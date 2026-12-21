import { REQUIRED_TABS, TAB_NAMES } from "@/constants/sheets";
import { tokenKey } from "@/lib/sheets/quota";
import {
  HISTORY_CACHE_MS,
  SheetsError,
  batchGetRanges,
  batchRead,
  historyCache,
  historyEpoch,
  historyInflight,
  quotedSheet,
  readOwner,
  spreadsheetMeta,
  type HistoryScope,
  type HistoryTables,
} from "@/lib/sheets/google-sheets-client";
import { prepareWorkbook, tableRows } from "@/lib/sheets/google-workbook-core";
import { headersCover } from "@/lib/sheets/google-tab-headers";
import type { TabGrid } from "@/lib/sheets/mutate";

const QUOTE_DOC_ID = "doc_id";

async function readQuoteDocIdColumn(token: string, spreadsheetId: string): Promise<string[][] | null> {
  try {
    const grids = await batchGetRanges(token, spreadsheetId, [`${quotedSheet(TAB_NAMES.quotes)}!A:A`]);
    return grids[0] ?? [];
  } catch (error) {
    if (error instanceof SheetsError && (error.status === 400 || error.status === 404)) return null;
    throw error;
  }
}

function rowsFromGrid(grid: TabGrid | undefined): Record<string, string>[] {
  if (!grid) return [];
  return tableRows([grid.headers, ...grid.rows]);
}

function historyCacheKey(token: string, spreadsheetId: string, scope: HistoryScope): string {
  return `${tokenKey(token)}:${spreadsheetId}:${scope}`;
}

async function healedHistory(
  token: string,
  spreadsheetId: string,
  ownerEmail: string,
  scope: HistoryScope,
): Promise<HistoryTables> {
  const prepared = await prepareWorkbook(token, spreadsheetId);
  return {
    title: prepared.title,
    ownerEmail,
    quotes: rowsFromGrid(prepared.grids[TAB_NAMES.quotes]),
    suppliers: scope === "ids" ? [] : rowsFromGrid(prepared.grids[TAB_NAMES.suppliers]),
  };
}

function quotesFromDocIdColumn(column: string[][]): HistoryTables | null {
  if ((column[0]?.[0] ?? "").trim() !== QUOTE_DOC_ID) return null;
  const quotes = column.slice(1).flatMap((row) => {
    const docId = (row[0] ?? "").trim();
    return docId ? [{ doc_id: docId }] : [];
  });
  return { title: "", ownerEmail: "", quotes, suppliers: [] };
}

async function loadHistoryTables(token: string, spreadsheetId: string, scope: HistoryScope): Promise<HistoryTables> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const titles = new Set(meta.sheets.map((sheet) => sheet.title));
  const schemaReady = REQUIRED_TABS.every((tab) => titles.has(tab.title));
  if (!schemaReady) {
    const ownerEmail = scope === "ids" ? "" : await readOwner(token, spreadsheetId);
    return healedHistory(token, spreadsheetId, ownerEmail, scope);
  }
  if (scope === "ids") {
    const column = await readQuoteDocIdColumn(token, spreadsheetId);
    const fromColumn = column ? quotesFromDocIdColumn(column) : null;
    if (fromColumn) {
      return { ...fromColumn, title: meta.title };
    }
  }
  const wanted = scope === "ids" ? [TAB_NAMES.quotes] : [TAB_NAMES.quotes, TAB_NAMES.suppliers];
  const valuesTask = batchRead(token, spreadsheetId, wanted).then(
    (values) => ({ ok: true as const, values }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  const [ownerEmail, valuesResult] = await Promise.all([
    scope === "ids" ? Promise.resolve("") : readOwner(token, spreadsheetId),
    valuesTask,
  ]);
  const structureReady =
    scope === "ids" ? titles.has(TAB_NAMES.quotes) : REQUIRED_TABS.every((tab) => titles.has(tab.title));
  const missed =
    !valuesResult.ok &&
    valuesResult.error instanceof SheetsError &&
    (valuesResult.error.status === 400 || valuesResult.error.status === 404);
  if (!valuesResult.ok && !missed && structureReady) throw valuesResult.error;
  if (!structureReady || !valuesResult.ok) return healedHistory(token, spreadsheetId, ownerEmail, scope);
  const headersOk = wanted.every((title) => headersCover(title, valuesResult.values.get(title)?.[0] ?? []));
  if (!headersOk) return healedHistory(token, spreadsheetId, ownerEmail, scope);
  return {
    title: meta.title,
    ownerEmail,
    quotes: tableRows(valuesResult.values.get(TAB_NAMES.quotes) ?? []),
    suppliers: scope === "ids" ? [] : tableRows(valuesResult.values.get(TAB_NAMES.suppliers) ?? []),
  };
}

/**
 * History screens only need quotes and suppliers. A healthy workbook reads those
 * tabs in parallel with metadata, and skips the second read that used to follow a heal.
 * `ids` is the home presence check: one read of the doc_id column.
 */
export function readHistoryTables(
  token: string,
  spreadsheetId: string,
  scope: HistoryScope = "full",
): Promise<HistoryTables> {
  const key = historyCacheKey(token, spreadsheetId, scope);
  const cached = historyCache.get(key);
  if (cached && Date.now() - cached.at < HISTORY_CACHE_MS) return Promise.resolve(cached.value);
  const pending = historyInflight.get(key);
  if (pending) return pending;
  const epoch = historyEpoch.get(key) ?? 0;
  const run = loadHistoryTables(token, spreadsheetId, scope)
    .then((value) => {
      if ((historyEpoch.get(key) ?? 0) === epoch) historyCache.set(key, { at: Date.now(), value });
      return value;
    })
    .finally(() => {
      if (historyInflight.get(key) === run) historyInflight.delete(key);
    });
  historyInflight.set(key, run);
  return run;
}
