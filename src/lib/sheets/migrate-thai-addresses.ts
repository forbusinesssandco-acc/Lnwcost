import { ISSUED_DOC_KINDS, TAB_NAMES } from "@/constants/sheets";
import { normalizeStoredThaiAddress } from "@/lib/geo/thai-address-fields";
import { issuedDocTabTitle } from "@/lib/sheets/issued-doc-tabs";
import { findKindSpreadsheet } from "@/lib/sheets/google-workbook-core";
import {
  batchRead,
  columnLetter,
  quotedSheet,
  spreadsheetMeta,
  writeRanges,
} from "@/lib/sheets/google-sheets-client";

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
    if (key) map.set(key, index);
  });
  return map;
}

export function planThaiAddressCellWrites(
  tab: string,
  grid: string[][],
  spec: TabMigrationSpec,
): { range: string; values: string[][] }[] {
  if (grid.length < 2) return [];
  const headers = headerIndexByName(grid[0] ?? []);
  const writes: { range: string; values: string[][] }[] = [];
  for (let rowIndex = 1; rowIndex < grid.length; rowIndex += 1) {
    const row = grid[rowIndex] ?? [];
    for (const column of spec.columns) {
      const colIndex = headers.get(column.toLowerCase());
      if (colIndex === undefined) continue;
      const raw = (row[colIndex] ?? "").trim();
      if (!raw) continue;
      const next = normalizeStoredThaiAddress(raw);
      if (next === raw) continue;
      writes.push({
        range: `${quotedSheet(tab)}!${columnLetter(colIndex)}${rowIndex + 1}`,
        values: [[next]],
      });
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
  const grids = await batchRead(token, spreadsheetId, toRead);

  const report: Record<string, number> = {};
  const allWrites: { range: string; values: string[][] }[] = [];
  for (const spec of filteredSpecs) {
    if (!existing.has(spec.title)) continue;
    const writes = planThaiAddressCellWrites(spec.title, grids.get(spec.title) ?? [], spec);
    if (writes.length > 0) report[spec.title] = writes.length;
    allWrites.push(...writes);
  }
  if (allWrites.length > 0) await flushAddressWrites(token, spreadsheetId, allWrites);
  return { report, updated: allWrites.length };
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