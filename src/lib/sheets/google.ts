import { REQUIRED_TABS } from "@/constants/sheets";
import { cellsFor, mergeExistingRow } from "@/lib/sheets/rows";
import { planSheetHeal } from "@/lib/sheets/heal";

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE = "https://www.googleapis.com/drive/v3/files";

export class SheetsError extends Error {
  constructor(readonly status: number) {
    super("sheets_failed");
  }
}

interface SheetProps {
  title: string;
  sheetId: number;
}

async function googleFetch<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const text = await response.text();
  if (!response.ok) throw new SheetsError(response.status);
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

export function columnLetter(index: number): string {
  let current = index + 1;
  let letters = "";
  while (current > 0) {
    const remainder = (current - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    current = Math.floor((current - 1) / 26);
  }
  return letters;
}

async function spreadsheetMeta(token: string, spreadsheetId: string): Promise<{ title: string; sheets: SheetProps[] }> {
  const data = await googleFetch<{
    properties?: { title?: string };
    sheets?: { properties?: { title?: string; sheetId?: number } }[];
  }>(token, `${SHEETS}/${spreadsheetId}?fields=properties.title,sheets.properties(sheetId,title)`);
  return {
    title: data.properties?.title ?? "",
    sheets: (data.sheets ?? []).map((sheet) => ({
      title: sheet.properties?.title ?? "",
      sheetId: sheet.properties?.sheetId ?? 0,
    })),
  };
}

async function readValues(token: string, spreadsheetId: string, tab: string): Promise<string[][]> {
  const data = await googleFetch<{ values?: unknown[][] }>(
    token,
    `${SHEETS}/${spreadsheetId}/values/${encodeURIComponent(tab)}`,
  );
  return (data.values ?? []).map((row) => row.map((cell) => String(cell ?? "")));
}

function rowObject(headers: string[], row: string[]): Record<string, string> {
  return Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]));
}

async function writeRanges(
  token: string,
  spreadsheetId: string,
  data: { range: string; values: string[][] }[],
): Promise<void> {
  if (data.length === 0) return;
  await googleFetch(token, `${SHEETS}/${spreadsheetId}/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ valueInputOption: "RAW", data }),
  });
}

async function appendRows(token: string, spreadsheetId: string, tab: string, rows: string[][]): Promise<void> {
  if (rows.length === 0) return;
  await googleFetch(
    token,
    `${SHEETS}/${spreadsheetId}/values/${encodeURIComponent(`${tab}!A1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values: rows }) },
  );
}

export async function readSpreadsheetTitle(token: string, spreadsheetId: string): Promise<string> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  return meta.title;
}

export async function readOwner(token: string, spreadsheetId: string): Promise<string> {
  try {
    const data = await googleFetch<{ owners?: { emailAddress?: string }[] }>(
      token,
      `${DRIVE}/${spreadsheetId}?fields=owners(emailAddress)`,
    );
    return data.owners?.[0]?.emailAddress ?? "";
  } catch {
    return "";
  }
}

export async function healSpreadsheet(token: string, spreadsheetId: string): Promise<{
  title: string;
  createdTabs: string[];
  addedHeaders: number;
}> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const snapshots = [];
  for (const sheet of meta.sheets) {
    if (!sheet.title) continue;
    const values = await readValues(token, spreadsheetId, sheet.title);
    snapshots.push({ title: sheet.title, headers: values[0] ?? [] });
  }
  const plan = planSheetHeal(snapshots);
  if (plan.createTabs.length > 0) {
    await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        requests: plan.createTabs.map((title) => ({ addSheet: { properties: { title } } })),
      }),
    });
  }
  const writes: { range: string; values: string[][] }[] = [];
  for (const title of plan.createTabs) {
    const headers = REQUIRED_TABS.find((tab) => tab.title === title)?.headers ?? [];
    writes.push({ range: `${title}!A1`, values: [[...headers]] });
  }
  for (const append of plan.appendHeaders) {
    const existing = snapshots.find((sheet) => sheet.title === append.tab)?.headers.length ?? 0;
    writes.push({ range: `${append.tab}!${columnLetter(existing)}1`, values: [append.headers] });
  }
  await writeRanges(token, spreadsheetId, writes);
  return {
    title: meta.title,
    createdTabs: plan.createTabs,
    addedHeaders: plan.appendHeaders.reduce((sum, item) => sum + item.headers.length, 0),
  };
}

export async function createSpreadsheet(token: string, title: string): Promise<{ spreadsheetId: string; title: string }> {
  const created = await googleFetch<{ spreadsheetId?: string; properties?: { title?: string } }>(token, SHEETS, {
    method: "POST",
    body: JSON.stringify({
      properties: { title },
      sheets: REQUIRED_TABS.map((tab) => ({ properties: { title: tab.title } })),
    }),
  });
  if (!created.spreadsheetId) throw new SheetsError(502);
  const writes = REQUIRED_TABS.map((tab) => ({
    range: `${tab.title}!A1`,
    values: [[...tab.headers]],
  }));
  await writeRanges(token, created.spreadsheetId, writes);
  return { spreadsheetId: created.spreadsheetId, title: created.properties?.title ?? title };
}

async function upsertTab(
  token: string,
  spreadsheetId: string,
  tab: string,
  records: Record<string, string>[],
  keyOf: (record: Record<string, string>) => string,
): Promise<void> {
  const values = await readValues(token, spreadsheetId, tab);
  const headers = values[0] ?? [];
  const existing = values.slice(1);
  const updates: { range: string; values: string[][] }[] = [];
  const appends: string[][] = [];
  for (const record of records) {
    const key = keyOf(record);
    const index = existing.findIndex((row) => keyOf(rowObject(headers, row)) === key);
    const current = index >= 0 ? rowObject(headers, existing[index] ?? []) : null;
    const merged = mergeExistingRow(current, record);
    const cells = cellsFor(headers, { ...(current ?? {}), ...merged });
    if (index >= 0) updates.push({ range: `${tab}!A${index + 2}`, values: [cells] });
    else appends.push(cells);
  }
  await writeRanges(token, spreadsheetId, updates);
  await appendRows(token, spreadsheetId, tab, appends);
}

export async function upsertDocument(
  token: string,
  spreadsheetId: string,
  records: {
    quote: Record<string, string>;
    lines: Record<string, string>[];
    supplier: Record<string, string>;
    history: Record<string, string>[];
    payments?: Record<string, string>[];
  },
  createdBy: string,
): Promise<void> {
  const quotes = await readTable(token, spreadsheetId, "quotes_and_bills");
  const existing = quotes.find((row) => row.doc_id === records.quote.doc_id);
  if (existing?.created_by && existing.created_by !== createdBy) throw new SheetsError(403);

  const suppliers = await readTable(token, spreadsheetId, "suppliers");
  const previousSupplier = suppliers.find((row) => row.supplier_id === records.supplier.supplier_id);
  const supplier = { ...records.supplier };
  if (previousSupplier) {
    for (const key of ["tax_id", "address", "phone", "email", "website", "note", "supplier_name"]) {
      if (!supplier[key]?.trim() && previousSupplier[key]?.trim()) supplier[key] = previousSupplier[key] ?? "";
    }
  }

  const payments = records.payments ?? [];
  await upsertTab(token, spreadsheetId, "quotes_and_bills", [records.quote], (row) => row.doc_id ?? "");
  await upsertTab(token, spreadsheetId, "suppliers", [supplier], (row) => row.supplier_id ?? "");
  await upsertTab(token, spreadsheetId, "line_items", records.lines, (row) => `${row.doc_id ?? ""}:${row.item_row_id ?? ""}`);
  await upsertTab(
    token,
    spreadsheetId,
    "price_history",
    records.history,
    (row) => row.history_id ?? "",
  );
  await upsertTab(token, spreadsheetId, "bank_accounts", payments, (row) => `${row.doc_id ?? ""}:${row.account_row_id ?? ""}`);

  const keep = new Set(records.lines.map((line) => line.item_row_id));
  const keepAccounts = new Set(payments.map((payment) => payment.account_row_id));
  await deleteRows(token, spreadsheetId, "line_items", (row) => row.doc_id === records.quote.doc_id && !keep.has(row.item_row_id ?? ""));
  await deleteRows(
    token,
    spreadsheetId,
    "price_history",
    (row) => row.doc_id === records.quote.doc_id && !keep.has(row.item_row_id ?? ""),
  );
  await deleteRows(
    token,
    spreadsheetId,
    "bank_accounts",
    (row) => row.doc_id === records.quote.doc_id && !keepAccounts.has(row.account_row_id ?? ""),
  );
}

export async function readTable(token: string, spreadsheetId: string, tab: string): Promise<Record<string, string>[]> {
  const values = await readValues(token, spreadsheetId, tab);
  if (values.length === 0) return [];
  const headers = values[0] ?? [];
  return values.slice(1).filter((row) => row.some((cell) => cell.trim() !== "")).map((row) => rowObject(headers, row));
}

async function deleteRows(
  token: string,
  spreadsheetId: string,
  tab: string,
  shouldDelete: (row: Record<string, string>) => boolean,
): Promise<void> {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const sheet = meta.sheets.find((item) => item.title === tab);
  if (!sheet) return;
  const values = await readValues(token, spreadsheetId, tab);
  const headers = values[0] ?? [];
  const indexes = values
    .slice(1)
    .map((row, index) => ({ index: index + 1, row: rowObject(headers, row) }))
    .filter((item) => shouldDelete(item.row))
    .map((item) => item.index)
    .sort((left, right) => right - left);
  if (indexes.length === 0) return;
  await googleFetch(token, `${SHEETS}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: indexes.map((index) => ({
        deleteDimension: {
          range: { sheetId: sheet.sheetId, dimension: "ROWS", startIndex: index, endIndex: index + 1 },
        },
      })),
    }),
  });
}

export async function deleteOwnedDocuments(
  token: string,
  spreadsheetId: string,
  docIds: string[],
  createdBy: string,
): Promise<number> {
  const quotes = await readTable(token, spreadsheetId, "quotes_and_bills");
  const owned = quotes.filter((row) => docIds.includes(row.doc_id ?? "") && row.created_by === createdBy);
  const allowed = new Set(owned.map((row) => row.doc_id ?? "").filter(Boolean));
  if (allowed.size === 0) return 0;
  const supplierIds = new Set(owned.map((row) => row.supplier_id ?? "").filter(Boolean));
  const match = (row: Record<string, string>) => allowed.has(row.doc_id ?? "");
  await deleteRows(token, spreadsheetId, "price_history", match);
  await deleteRows(token, spreadsheetId, "line_items", match);
  await deleteRows(token, spreadsheetId, "bank_accounts", match);
  await deleteRows(token, spreadsheetId, "quotes_and_bills", match);

  const remaining = await readTable(token, spreadsheetId, "quotes_and_bills");
  const stillUsed = new Set(remaining.map((row) => row.supplier_id ?? "").filter(Boolean));
  await deleteRows(
    token,
    spreadsheetId,
    "suppliers",
    (row) => supplierIds.has(row.supplier_id ?? "") && !stillUsed.has(row.supplier_id ?? ""),
  );
  return allowed.size;
}
