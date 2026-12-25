import { ISSUED_DOC_KINDS, TAB_NAMES } from "@/constants/sheets";
import { issuedDocTabTitle } from "@/lib/sheets/issued-doc-tabs";
import {
  storedBankAccountDigits,
  storedPromptPayId,
  storedSheetPhoneCell,
  storedThaiPhone,
  storedThaiTaxId,
} from "@/lib/format/stored-identifiers";
import { listMarkedKindSpreadsheets, resolveKindSpreadsheetId } from "@/lib/sheets/google-workbook-core";
import {
  batchRead,
  columnLetter,
  quotedSheet,
  spreadsheetMeta,
  writeRanges,
} from "@/lib/sheets/google-sheets-client";

type ColumnNormalizer = (value: string) => string;

type TabMigrationSpec = {
  title: string;
  columns: Record<string, ColumnNormalizer>;
};

const TAX: ColumnNormalizer = storedThaiTaxId;
const PHONE: ColumnNormalizer = storedThaiPhone;
const BANK: ColumnNormalizer = storedBankAccountDigits;
const PROMPT_PAY: ColumnNormalizer = storedPromptPayId;
const PHONE_SLASH: ColumnNormalizer = storedSheetPhoneCell;

function identifierMigrationTabs(): TabMigrationSpec[] {
  const issuedDocSpecs: TabMigrationSpec[] = ISSUED_DOC_KINDS.map((kind) => {
    const title = issuedDocTabTitle(kind);
    return {
      title: title ?? `${kind}_documents`,
      columns: {
        counterparty_tax_id: TAX,
        counterparty_phone: PHONE,
      },
    };
  });
  return [
    {
      title: TAB_NAMES.companies,
      columns: {
        tax_id: TAX,
        phone: PHONE,
        bank_account_number: BANK,
        prompt_pay_id: PROMPT_PAY,
      },
    },
    {
      title: TAB_NAMES.suppliers,
      columns: { tax_id: TAX, phone: PHONE_SLASH },
    },
    {
      title: TAB_NAMES.customers,
      columns: { tax_id: TAX, phone: PHONE_SLASH },
    },
    {
      title: TAB_NAMES.quotes,
      columns: {
        seller_tax_id: TAX,
        seller_phone: PHONE,
        seller_mobile: PHONE,
        customer_tax_id: TAX,
        customer_phone: PHONE,
      },
    },
    {
      title: TAB_NAMES.banks,
      columns: { account_number: BANK },
    },
    {
      title: TAB_NAMES.salesDocs,
      columns: { counterparty_tax_id: TAX, counterparty_phone: PHONE },
    },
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

export function planIdentifierDigitCellWrites(
  tab: string,
  grid: string[][],
  spec: TabMigrationSpec,
): { range: string; values: string[][] }[] {
  if (grid.length < 2) return [];
  const headers = headerIndexByName(grid[0] ?? []);
  const writes: { range: string; values: string[][] }[] = [];
  for (let rowIndex = 1; rowIndex < grid.length; rowIndex += 1) {
    const row = grid[rowIndex] ?? [];
    for (const [column, normalize] of Object.entries(spec.columns)) {
      const colIndex = headers.get(column.toLowerCase());
      if (colIndex === undefined) continue;
      const raw = (row[colIndex] ?? "").trim();
      if (!raw) continue;
      const next = normalize(raw);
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

async function flushIdentifierWrites(
  token: string,
  spreadsheetId: string,
  writes: { range: string; values: string[][] }[],
): Promise<void> {
  for (let offset = 0; offset < writes.length; offset += WRITE_CHUNK) {
    await writeRanges(token, spreadsheetId, writes.slice(offset, offset + WRITE_CHUNK));
  }
}

export async function migrateSpreadsheetIdentifierDigits(
  token: string,
  spreadsheetId: string,
  options?: { tabTitles?: readonly string[] },
): Promise<{ report: Record<string, number>; updated: number }> {
  const specs = identifierMigrationTabs();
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
    const writes = planIdentifierDigitCellWrites(spec.title, grids.get(spec.title) ?? [], spec);
    if (writes.length > 0) report[spec.title] = writes.length;
    allWrites.push(...writes);
  }
  if (allWrites.length > 0) await flushIdentifierWrites(token, spreadsheetId, allWrites);
  return { report, updated: allWrites.length };
}

/** ชีตหลัก + ชีตชนิดเอกสารออก (ถ้ามี) — แปลงเลข/เบอร์/บัญชีในชีตเป็นหลัก digit */
export async function migrateWorkbookIdentifierDigits(
  token: string,
  spreadsheetId: string,
): Promise<{ ok: true; report: Record<string, number>; updated: number; kindSheets: string[] }> {
  const main = await migrateSpreadsheetIdentifierDigits(token, spreadsheetId);
  const report = { ...main.report };
  let updated = main.updated;
  const kindSheets: string[] = [];

  const marked = await listMarkedKindSpreadsheets(token);
  for (const kind of ISSUED_DOC_KINDS) {
    const kindId = await resolveKindSpreadsheetId(token, kind, marked);
    if (!kindId || kindId === spreadsheetId) continue;
    const tab = issuedDocTabTitle(kind);
    if (!tab) continue;
    const kindResult = await migrateSpreadsheetIdentifierDigits(token, kindId, { tabTitles: [tab] });
    kindSheets.push(kindId);
    for (const [tabTitle, count] of Object.entries(kindResult.report)) {
      const key = `${kindId}:${tabTitle}`;
      report[key] = count;
      updated += count;
    }
  }

  return { ok: true, report, updated, kindSheets };
}