import * as XLSX from "xlsx";
import { sheetDataRowOffset } from "@/lib/sheets/sheet-header-rows";
import {
  activeSpreadsheetTitleNames,
  appendTabValues,
  createSpreadsheet,
  readSheetPrefix,
  readTabValues,
  syncSupplierRecords,
} from "@/lib/sheets/google";
import { spreadsheetMeta } from "@/lib/sheets/google-sheets-client";
import { uniqueSheetTitle, defaultSheetBase } from "@/lib/sheet-title";
import { supplierIdFromName } from "@/lib/sheets/ids";
import { rowsToFieldMaps } from "@/lib/import/assemble";
import type { MapSection } from "@/lib/import/column-map";
import {
  cellsToSupplier,
  destTabHasHeaders,
  pairDestHeaders,
  planSupplierAppend,
  type DestFieldMap,
} from "@/lib/import/supplier-sheet-merge";
import { pairHeaders, type ColumnPair } from "@/lib/import/column-map";

export type SourceMapping = {
  pageTitles: string[];
  fields: { field: string; sourceIndex: number; section: MapSection }[];
  headers?: string[];
};

function xlsxSheetRows(bytes: Uint8Array, tabName: string): string[][] {
  const book = XLSX.read(bytes, { type: "array" });
  const sheet = book.Sheets[tabName];
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: "", raw: false }) as string[][];
}

function dataRows(allRows: string[][]): string[][] {
  if (allRows.length === 0) return [];
  const headerPrefix = allRows.length >= 2 ? allRows.slice(0, 2) : [allRows[0] ?? []];
  const skip = allRows.length >= 2 ? sheetDataRowOffset(headerPrefix) : 1;
  return allRows.slice(skip).filter((row) => row.some((cell) => String(cell ?? "").trim()));
}

export async function readDestTabs(token: string, spreadsheetId: string) {
  const meta = await spreadsheetMeta(token, spreadsheetId);
  const tabs = [];
  for (const sheet of meta.sheets) {
    if (!sheet.title) continue;
    const values = await readSheetPrefix(token, spreadsheetId, sheet.title, 1);
    tabs.push({
      title: sheet.title,
      headers: (values[0] ?? []).map((cell) => String(cell ?? "")),
    });
  }
  return { title: meta.title, tabs };
}

function incomingFromMaps(
  rows: string[][],
  fields: { field: string; sourceIndex: number; section: MapSection }[],
): Record<string, string>[] {
  return rowsToFieldMaps(rows, fields, false).map((mapped) =>
    cellsToSupplier(
      fields.map((field) => mapped[field.field] ?? ""),
      fields.map((field, sourceIndex) => ({ sourceIndex, field: field.field })),
    ),
  );
}

export async function readSourceSuppliers(options: {
  token: string;
  kind: "sheet" | "xlsx";
  sourceSpreadsheetId?: string;
  bytes?: Uint8Array;
  groups: SourceMapping[];
}): Promise<Record<string, string>[]> {
  const incoming: Record<string, string>[] = [];
  for (const group of options.groups) {
    if (!group.fields.some((field) => field.field === "supplier_name" || field.field === "doc_number")) continue;
    if (options.kind === "xlsx" && options.bytes) {
      const book = XLSX.read(options.bytes, { type: "array" });
      for (const name of book.SheetNames) {
        const allRows = xlsxSheetRows(options.bytes, name);
        const headers = (allRows[0] ?? []).map((cell) => String(cell ?? ""));
        if (group.headers && group.headers.join("\u001f") !== headers.join("\u001f") && options.groups.length > 1) {
          continue;
        }
        incoming.push(...incomingFromMaps(dataRows(allRows), group.fields));
      }
      continue;
    }
    for (const title of group.pageTitles) {
      const tab = title.includes(" · ") ? title.slice(title.lastIndexOf(" · ") + 3) : title;
      if (!options.sourceSpreadsheetId) continue;
      const rows = dataRows(await readTabValues(options.token, options.sourceSpreadsheetId, tab, true));
      incoming.push(...incomingFromMaps(rows, group.fields));
    }
  }
  return incoming.filter((row) => row.supplier_name?.trim());
}

export async function appendSuppliersToUserSheet(options: {
  token: string;
  destSpreadsheetId: string;
  destTab: string;
  destMaps: DestFieldMap[];
  incoming: Record<string, string>[];
}) {
  const values = await readTabValues(options.token, options.destSpreadsheetId, options.destTab, true);
  const headers = (values[0] ?? []).map((cell) => String(cell ?? ""));
  if (!destTabHasHeaders(headers)) {
    return { written: 0, skipped: 0, suppliers: [] as Record<string, string>[], error: "แท็บปลายทางยังไม่มีหัวคอลัมน์ — ใส่หัวคอลัมน์ก่อน หรือสร้างชีตใหม่" };
  }
  const destPairs = destPairsFromMaps(headers, options.destMaps);
  const plan = planSupplierAppend({
    destHeaders: headers,
    destRows: values.slice(1),
    destPairs: destPairs.some((pair) => pair.field) ? destPairs : pairDestHeaders(headers),
    incoming: options.incoming,
  });
  if (plan.error) return { written: 0, skipped: 0, suppliers: [], error: plan.error };
  await appendTabValues(options.token, options.destSpreadsheetId, options.destTab, plan.append);
  return { written: plan.written.length, skipped: plan.skipped, suppliers: plan.written };
}

export async function ensureMainAndSyncSuppliers(options: {
  token: string;
  mainSpreadsheetId: string;
  suppliers: Record<string, string>[];
  createdBy: string;
}) {
  let mainId = options.mainSpreadsheetId.trim();
  let mainTitle = "";
  let createdMain = false;
  if (!mainId) {
    const title = uniqueSheetTitle(defaultSheetBase(), await activeSpreadsheetTitleNames(options.token));
    const created = await createSpreadsheet(options.token, title);
    mainId = created.spreadsheetId;
    mainTitle = created.title;
    createdMain = true;
  }
  const now = new Date().toISOString();
  const rows = options.suppliers
    .filter((row) => row.supplier_name?.trim())
    .map((row) => ({
      supplier_id: supplierIdFromName(row.supplier_name ?? ""),
      supplier_name: row.supplier_name ?? "",
      tax_id: row.tax_id ?? "",
      branch: row.branch ?? "",
      branch_code: row.branch_code ?? "",
      address_line1: row.address_line1 ?? row.address ?? "",
      address_line2: row.address_line2 ?? "",
      address_subdistrict: row.address_subdistrict ?? "",
      address_district: row.address_district ?? "",
      address_province: row.address_province ?? "",
      address_postal_code: row.address_postal_code ?? "",
      address_country_code: row.address_country_code ?? "",
      phone: row.phone ?? "",
      email: row.email ?? "",
      website: row.website ?? "",
      note: row.note ?? "",
      created_at: now,
    }));
  if (rows.length > 0) {
    await syncSupplierRecords(options.token, mainId, rows);
  }
  return { mainSpreadsheetId: mainId, mainTitle, createdMain };
}

export function destPairsFromMaps(headers: string[], maps: DestFieldMap[]): ColumnPair[] {
  const base = pairHeaders(headers);
  return base.map((pair) => {
    const mapped = maps.find((item) => item.sourceIndex === pair.sourceIndex);
    if (!mapped) return { ...pair, field: null, section: null };
    return { ...pair, field: mapped.field, section: "suppliers" as const, confidence: pair.field === mapped.field ? pair.confidence : "unsure" };
  });
}
