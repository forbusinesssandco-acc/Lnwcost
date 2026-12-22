import { ISSUED_DOC_KINDS, TAB_NAMES } from "@/constants/sheets";
import { sheetAddressColumns } from "@/lib/geo/structured-address";
import { appendMissingHeaders, structuredAddressFields as fields } from "@/lib/sheets/heal";
import { sheetDataRowOffset } from "@/lib/sheets/sheet-header-rows";
import { issuedDocTabTitle } from "@/lib/sheets/issued-doc-tabs";
import { findKindSpreadsheet } from "@/lib/sheets/google-workbook-core";
import {
  batchRead,
  columnLetter,
  googleFetch,
  quotedSheet,
  spreadsheetMeta,
  writeRanges,
  SHEETS_V4,
} from "@/lib/sheets/google-sheets-client";

const COMBINED_ADDRESS_HEADERS = new Set(["address", "seller_address", "customer_address", "counterparty_address"]);

type TabMigrationSpec = {
  title: string;
  columns: readonly string[];
};

function addressMigrationTabs(): TabMigrationSpec[] {
  const issuedDocSpecs: TabMigrationSpec[] = ISSUED_DOC_KINDS.map((kind) => {
    const title = issuedDocTabTitle(kind);
    return {
      title: title ?? `${kind}_documents`,
      columns: ["counterparty_address"],
    };
  });
  return [
    { title: TAB_NAMES.companies, columns: ["address"] },
    { title: TAB_NAMES.suppliers, columns: ["address"] },
    { title: TAB_NAMES.customers, columns: ["address"] },
    {
      title: TAB_NAMES.quotes,
      columns: ["seller_address", "customer_address"],
    },
    { title: TAB_NAMES.salesDocs, columns: ["counterparty_address"] },
    ...issuedDocSpecs,
  ];
}

function headerIndexByName(headerRow: string[]): Map<string, number> {
  const map = new Map<string, number>();
  headerRow.forEach((raw, index) => {
    const key = raw.trim().toLowerCase();
    if (key) map.set(key, map.has(key) ? -1 : index);
  });
  return map;
}

export function planThaiAddressCellWrites(
  tab: string,
  grid: string[][],
  spec: TabMigrationSpec,
): { range: string; values: string[][] }[] {
  const first = [...(grid[0] ?? [])];
  const headers = headerIndexByName(first);
  const writes: { range: string; values: string[][] }[] = [];
  const sources = spec.columns.filter((column) => (headers.get(column) ?? -1) >= 0);
  const missing = sources.flatMap((column) =>
    fields.map((field) => column.replace(/address$/, field)).filter((key) => !headers.has(key)),
  );
  if (missing.length) {
    const start = appendMissingHeaders([first, ...grid.slice(1)], missing);
    missing.forEach((key, index) => headers.set(key, start + index));
    writes.push({ range: `${quotedSheet(tab)}!${columnLetter(start)}1`, values: [missing] });
  }
  for (let rowIndex = sheetDataRowOffset(grid); rowIndex < grid.length; rowIndex += 1) {
    const row = grid[rowIndex] ?? [];
    for (const column of sources) {
      const raw = row[headers.get(column)!] ?? "";
      if (!raw.trim() || raw.startsWith("=")) continue;
      const prefix = column.replace(/address$/, "");
      const parsed = sheetAddressColumns(raw, prefix);
      for (const field of fields) {
        const key = prefix + field;
        const index = headers.get(key);
        if (index === undefined || index < 0 || row[index] || !parsed[key]) continue;
        writes.push({
          range: `${quotedSheet(tab)}!${columnLetter(index)}${rowIndex + 1}`,
          values: [[parsed[key]]],
        });
      }
    }
  }
  return writes;
}

const WRITE_CHUNK = 200;

async function flushAddressWrites(
  token: string,
  spreadsheetId: string,
  writes: { range: string; values: string[][] }[],
): Promise<void> {
  for (let offset = 0; offset < writes.length; offset += WRITE_CHUNK) {
    await writeRanges(token, spreadsheetId, writes.slice(offset, offset + WRITE_CHUNK));
  }
}

export async function migrateSpreadsheetThaiAddresses(
  token: string,
  spreadsheetId: string,
  options?: { tabTitles?: readonly string[] },
): Promise<{ report: Record<string, number>; updated: number }> {
  const specs = addressMigrationTabs();
  const wantedTitles = options?.tabTitles;
  const filteredSpecs = wantedTitles
    ? specs.filter((spec) => wantedTitles.includes(spec.title))
    : specs;

  const meta = await spreadsheetMeta(token, spreadsheetId);
  const existing = new Set(meta.sheets.map((sheet) => sheet.title));
  const toRead = filteredSpecs.map((spec) => spec.title).filter((title) => existing.has(title));
  const grids = await batchRead(token, spreadsheetId, toRead, "FORMULA");

  const report: Record<string, number> = {};
  const allWrites: { range: string; values: string[][] }[] = [];
  for (const spec of filteredSpecs) {
    if (!existing.has(spec.title)) continue;
    const writes = planThaiAddressCellWrites(spec.title, grids.get(spec.title) ?? [], spec);
    if (writes.length > 0) report[spec.title] = writes.length;
    allWrites.push(...writes);
  }
  if (allWrites.length > 0) await flushAddressWrites(token, spreadsheetId, allWrites);
  const dropped = await dropCombinedAddressColumns(token, spreadsheetId, toRead);
  return { report, updated: allWrites.length + dropped };
}

async function dropCombinedAddressColumns(
  token: string,
  spreadsheetId: string,
  titles: string[],
): Promise<number> {
  if (titles.length === 0) return 0;
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const grids = await batchRead(token, spreadsheetId, titles, "FORMULA");
  const requests: { deleteDimension: { range: { sheetId: number; dimension: "COLUMNS"; startIndex: number; endIndex: number } } }[] = [];
  for (const title of titles) {
    const sheetId = meta.sheets.find((sheet) => sheet.title === title)?.sheetId;
    if (sheetId == null) continue;
    const headers = grids.get(title)?.[0] ?? [];
    const indexes = headers
      .map((header, index) => (COMBINED_ADDRESS_HEADERS.has(header.trim()) ? index : -1))
      .filter((index) => index >= 0)
      .sort((a, b) => b - a);
    for (const startIndex of indexes) {
      requests.push({ deleteDimension: { range: { sheetId, dimension: "COLUMNS", startIndex, endIndex: startIndex + 1 } } });
    }
  }
  if (requests.length === 0) return 0;
  await googleFetch(token, `${SHEETS_V4}/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests }),
  });
  return requests.length;
}

export async function migrateWorkbookThaiAddresses(
  token: string,
  spreadsheetId: string,
): Promise<{ ok: true; report: Record<string, number>; updated: number; kindSheets: string[] }> {
  const main = await migrateSpreadsheetThaiAddresses(token, spreadsheetId);
  const report = { ...main.report };
  let updated = main.updated;
  const kindSheets: string[] = [];

  for (const kind of ISSUED_DOC_KINDS) {
    const kindId = await findKindSpreadsheet(token, kind);
    if (!kindId || kindId === spreadsheetId) continue;
    const tab = issuedDocTabTitle(kind);
    if (!tab) continue;
    const kindResult = await migrateSpreadsheetThaiAddresses(token, kindId, { tabTitles: [tab] });
    kindSheets.push(kindId);
    for (const [tabTitle, count] of Object.entries(kindResult.report)) {
      const key = `${kindId}:${tabTitle}`;
      report[key] = count;
      updated += count;
    }
  }

  return { ok: true, report, updated, kindSheets };
}