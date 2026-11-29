import * as XLSX from "xlsx";
import { toMarkdownBytes } from "@firecrawl/anydoc";
import { anydocFormatFromFileName } from "@/lib/anydoc/formats";
import { SHEETS_SYNC_CHUNK } from "@/constants/sheets";
import { assembleSyncRecords, rowsToFieldMaps } from "@/lib/import/assemble";
import type { MapSection } from "@/lib/import/column-map";
import { parsePageRef, prefixPageId } from "@/lib/import/page-ref";
import { convertWithGoogleVision, visionConfigured } from "@/lib/ocr/vision-document";
import { markdownTableFromWords } from "@/lib/ocr/vision-layout";
import { visionDocumentRead } from "@/lib/ocr/google-vision";
import { pdfFirstPagePng } from "@/lib/ocr/pdf-page-image";
import { sheetDataRowOffset } from "@/lib/sheets/sheet-header-rows";
import { readSheetPrefix, readSpreadsheetColumnChunk, syncRecords, type DocumentWriteResult } from "@/lib/sheets/google";
import type { SyncRecords } from "@/lib/sheets/rows";

export type CommitMapping = {
  pageIds: string[];
  pageTitles: string[];
  fields: { field: string; sourceIndex: number; section: MapSection }[];
};

function parseMarkdownTables(markdown: string): string[][][] {
  const tables: string[][][] = [];
  const lines = markdown.split(/\r?\n/);
  let block: string[] = [];
  let inTable = false;
  const flush = () => {
    if (block.length === 0) return;
    const rows: string[][] = [];
    for (const line of block) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("|")) continue;
      const inner = trimmed.replace(/^\|/, "").replace(/\|$/, "");
      if (/^[\s\-:|]+$/.test(inner)) continue;
      const cells = trimmed
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim().replace(/\\\|/g, "|"));
      if (cells.length > 0) rows.push(cells);
    }
    if (rows.length > 0) tables.push(rows);
    block = [];
    inTable = false;
  };
  for (const line of lines) {
    if (line.trim().startsWith("|")) {
      inTable = true;
      block.push(line);
    } else if (inTable) flush();
  }
  flush();
  return tables;
}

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

export type ImportFileBlob = { bytes: Uint8Array; name: string };

function shouldImportDocPage(pageId: string, pageIds: string[], fileCount: number): boolean {
  if (pageIds.length === 0) return true;
  if (pageIds.includes(pageId)) return true;
  if (fileCount === 1) return pageIds.includes(parsePageRef(pageId).localId);
  return false;
}

export async function commitXlsxImport(options: {
  token: string;
  files: ImportFileBlob[];
  destSpreadsheetId: string;
  createdBy: string;
  mapping: CommitMapping;
}): Promise<{ written: number; skipped: number; failed: number }> {
  const fieldRows: Record<string, string>[] = [];
  const sheets: { fileIndex: number; sheetName: string }[] = [];
  if (options.mapping.pageIds.length > 0) {
    for (const pageId of options.mapping.pageIds) {
      const { fileIndex, localId } = parsePageRef(pageId);
      sheets.push({ fileIndex, sheetName: localId });
    }
  } else if (options.files[0]) {
    const book = XLSX.read(options.files[0].bytes, { type: "array" });
    const titles = new Set(options.mapping.pageTitles);
    for (const name of book.SheetNames) {
      if (titles.has(name)) sheets.push({ fileIndex: 0, sheetName: name });
    }
  }

  for (const { fileIndex, sheetName } of sheets) {
    const file = options.files[fileIndex];
    if (!file) continue;
    const book = XLSX.read(file.bytes, { type: "array" });
    const sheet = book.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: "", raw: false }) as string[][];
    const data = rows.slice(1);
    for (let index = 0; index < data.length; index += SHEETS_SYNC_CHUNK) {
      const chunk = data.slice(index, index + SHEETS_SYNC_CHUNK).map((row) => row.map((cell) => String(cell ?? "")));
      fieldRows.push(...rowsToFieldMaps(chunk, options.mapping.fields, false));
    }
  }

  const documents = assembleSyncRecords(fieldRows, {
    createdBy: options.createdBy,
    now: new Date().toISOString(),
    source: "import-xlsx",
  });
  return writeChunks(options.token, options.destSpreadsheetId, documents, options.createdBy);
}

async function tablesFromPdfOrImage(bytes: Uint8Array, fileName: string): Promise<string[][][]> {
  const format = anydocFormatFromFileName(fileName);
  if (format) {
    try {
      const markdown = await toMarkdownBytes(bytes, format);
      const tables = parseMarkdownTables(markdown);
      if (tables.length > 0) return tables;
    } catch {
      /* fall through */
    }
  }
  if (!visionConfigured()) return [];
  const lower = fileName.toLowerCase();
  const imageBytes = lower.endsWith(".pdf") ? await pdfFirstPagePng(bytes) : bytes;
  const read = await visionDocumentRead(imageBytes);
  const fromWords = parseMarkdownTables(markdownTableFromWords(read.words));
  if (fromWords.length > 0) return fromWords;
  const converted = await convertWithGoogleVision(bytes, fileName);
  if (!converted) return [];
  // Rebuild a single synthetic table from extraction when layout tables are missing.
  if (converted.lines.length === 0) return [];
  const header = ["ซัพพลายเออร์", "เลขที่", "ชื่อสินค้า", "จำนวน", "หน่วย", "ราคา", "จำนวนเงิน"];
  const rows = converted.lines.map((line) => [
    converted.supplierName ?? "",
    converted.docNumber ?? "",
    line.name,
    line.quantity,
    line.unit,
    line.unitPrice ?? "",
    line.amount,
  ]);
  return [[header, ...rows]];
}

export async function commitPdfOrImageImport(options: {
  token: string;
  files: ImportFileBlob[];
  destSpreadsheetId: string;
  createdBy: string;
  mapping: CommitMapping;
}): Promise<{ written: number; skipped: number; failed: number }> {
  const fieldRows: Record<string, string>[] = [];
  for (let fileIndex = 0; fileIndex < options.files.length; fileIndex += 1) {
    const file = options.files[fileIndex]!;
    const tables = await tablesFromPdfOrImage(file.bytes, file.name);
    tables.forEach((table, tableIndex) => {
      const localIds = [`doc-${tableIndex + 1}`, `vision-${tableIndex + 1}`];
      const pageIds = localIds.map((localId) =>
        options.files.length > 1 ? prefixPageId(fileIndex, localId) : localId,
      );
      const selected = pageIds.some((id) => shouldImportDocPage(id, options.mapping.pageIds, options.files.length));
      if (!selected) return;
      const data = table.slice(1);
      fieldRows.push(...rowsToFieldMaps(data, options.mapping.fields, false));
    });
  }
  const documents = assembleSyncRecords(fieldRows, {
    createdBy: options.createdBy,
    now: new Date().toISOString(),
    source: "import-document",
  });
  return writeChunks(options.token, options.destSpreadsheetId, documents, options.createdBy);
}
