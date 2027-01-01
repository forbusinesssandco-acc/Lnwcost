import * as XLSX from "xlsx";
import { SHEETS_SYNC_CHUNK } from "@/constants/sheets";
import { assembleSyncRecords, rowsToFieldMaps } from "@/lib/import/assemble";
import type { MapSection } from "@/lib/import/column-map";
import { SHEET_IMPORT_ROWS_MAX } from "@/lib/resource-limits";
import { sheetDataRowOffset } from "@/lib/sheets/sheet-header-rows";
import { readSheetPrefix, readSpreadsheetColumnChunk, syncRecords, type DocumentWriteResult } from "@/lib/sheets/google";
import type { SyncRecords } from "@/lib/sheets/rows";

export type CommitMapping = {
  pageIds: string[];
  pageTitles: string[];
  fields: { field: string; sourceIndex: number; section: MapSection }[];
};

async function writeChunks(
  token: string,
  spreadsheetId: string,
  documents: SyncRecords[],
  createdBy: string,
): Promise<{ written: number; skipped: number; failed: number }> {
  let written = 0;
  let skipped = 0;
  let failed = 0;
  for (let index = 0; index < documents.length; index += SHEETS_SYNC_CHUNK) {
    const chunk = documents.slice(index, index + SHEETS_SYNC_CHUNK);
    const results: DocumentWriteResult[] = await syncRecords(token, spreadsheetId, chunk, createdBy);
    for (const result of results) {
      if (!result.ok) failed += 1;
      else if (result.unchanged) skipped += 1;
      else written += 1;
    }
  }
  return { written, skipped, failed };
}

export async function commitGoogleSheetImport(options: {
  token: string;
  sourceSpreadsheetId: string;
  destSpreadsheetId: string;
  createdBy: string;
  mapping: CommitMapping;
}): Promise<{ written: number; skipped: number; failed: number }> {
  const indexes = options.mapping.fields.map((field) => field.sourceIndex);
  const fieldRows: Record<string, string>[] = [];
  for (const title of options.mapping.pageTitles) {
    const prefix = await readSheetPrefix(options.token, options.sourceSpreadsheetId, title, 2);
    let start = (prefix.length > 0 ? sheetDataRowOffset(prefix) : 1) + 1;
    for (;;) {
      const end = start + SHEETS_SYNC_CHUNK - 1;
      const chunk = await readSpreadsheetColumnChunk(
        options.token,
        options.sourceSpreadsheetId,
        title,
        indexes,
        start,
        end,
      );
      if (chunk.length === 0) break;
      fieldRows.push(...rowsToFieldMaps(chunk, options.mapping.fields, true));
      if (fieldRows.length > SHEET_IMPORT_ROWS_MAX) throw new Error("ชีตต้นทางมีแถวมากเกินกำหนด");
      if (chunk.length < SHEETS_SYNC_CHUNK) break;
      start = end + 1;
    }
  }
  const documents = assembleSyncRecords(fieldRows, {
    createdBy: options.createdBy,
    now: new Date().toISOString(),
    source: "import-sheet",
  });
  return writeChunks(options.token, options.destSpreadsheetId, documents, options.createdBy);
}

function xlsxSheetRows(bytes: Uint8Array, tabName: string): string[][] {
  const book = XLSX.read(bytes, { type: "array" });
  const sheet = book.Sheets[tabName];
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: "", raw: false }) as string[][];
}

function xlsxDataRows(allRows: string[][]): string[][] {
  if (allRows.length === 0) return [];
  const headerPrefix = allRows.length >= 2 ? allRows.slice(0, 2) : [allRows[0] ?? []];
  const skip = allRows.length >= 2 ? sheetDataRowOffset(headerPrefix) : 1;
  return allRows.slice(skip).filter((row) => row.some((cell) => String(cell ?? "").trim()));
}

export async function commitXlsxImport(options: {
  bytes: Uint8Array;
  token: string;
  destSpreadsheetId: string;
  createdBy: string;
  mapping: CommitMapping;
}): Promise<{ written: number; skipped: number; failed: number }> {
  const fieldRows: Record<string, string>[] = [];
  for (const tabName of options.mapping.pageIds) {
    const data = xlsxDataRows(xlsxSheetRows(options.bytes, tabName));
    if (data.length === 0) continue;
    fieldRows.push(...rowsToFieldMaps(data, options.mapping.fields, false));
  }
  const documents = assembleSyncRecords(fieldRows, {
    createdBy: options.createdBy,
    now: new Date().toISOString(),
    source: "import-xlsx",
  });
  return writeChunks(options.token, options.destSpreadsheetId, documents, options.createdBy);
}
