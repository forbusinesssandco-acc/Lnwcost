import * as XLSX from "xlsx";
import { toMarkdownBytes } from "@firecrawl/anydoc";
import { anydocFormatFromFileName } from "@/lib/anydoc/formats";
import { AiNotConfiguredError } from "@/lib/ai/provider";
import {
  applySuggestedPairs,
  groupHeaderPages,
  type HeaderGroup,
  type HeaderPage,
} from "@/lib/import/column-map";
import { suggestColumnPairs } from "@/lib/import/suggest";
import { convertWithGoogleVision, visionConfigured } from "@/lib/ocr/vision-document";
import { markdownTableFromWords } from "@/lib/ocr/vision-layout";
import { visionDocumentRead } from "@/lib/ocr/google-vision";
import { pdfFirstPagePng } from "@/lib/ocr/pdf-page-image";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { prefixPages } from "@/lib/import/page-ref";
import { readSpreadsheetHeaderRows } from "@/lib/sheets/google";

export type ImportSourceKind = "sheet" | "xlsx" | "pdf" | "image";

export interface ImportPreview {
  sourceKind: ImportSourceKind;
  sourceLabel: string;
  spreadsheetId?: string;
  groups: HeaderGroup[];
  usedAi: boolean;
  usedVision: boolean;
  note?: string;
}

function parseMarkdownTableBlocks(markdown: string): string[][][] {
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
    } else if (inTable) {
      flush();
    }
  }
  flush();
  return tables;
}

function pagesFromTables(tables: string[][][], prefix: string): HeaderPage[] {
  return tables
    .map((table, index) => ({
      id: `${prefix}-${index + 1}`,
      title: `${prefix} ${index + 1}`,
      headers: (table[0] ?? []).map((cell) => String(cell ?? "")),
    }))
    .filter((page) => page.headers.some((header) => header.trim()));
}

async function enrichGroupsWithAi(groups: HeaderGroup[], allowAi: boolean): Promise<{ groups: HeaderGroup[]; usedAi: boolean }> {
  if (!allowAi) return { groups, usedAi: false };
  let usedAi = false;
  const next: HeaderGroup[] = [];
  for (const group of groups) {
    const unsure = group.pairs
      .filter((pair) => pair.confidence === "unsure" && pair.sourceHeader.trim())
      .map((pair) => ({ sourceIndex: pair.sourceIndex, sourceHeader: pair.sourceHeader }));
    if (unsure.length === 0) {
      next.push(group);
      continue;
    }
    try {
      const suggestions = await suggestColumnPairs(unsure);
      usedAi = true;
      next.push({ ...group, pairs: applySuggestedPairs(group.pairs, suggestions) });
    } catch (error) {
      if (error instanceof AiNotConfiguredError) {
        next.push(group);
        continue;
      }
      next.push(group);
    }
  }
  return { groups: next, usedAi };
}

export async function previewGoogleSheet(
  token: string,
  input: string,
  allowAi: boolean,
): Promise<ImportPreview> {
  const spreadsheetId = parseSpreadsheetId(input);
  if (!spreadsheetId) throw new Error("วางลิงก์หรือรหัส Google Sheet ที่ถูกต้อง");
  const read = await readSpreadsheetHeaderRows(token, spreadsheetId);
  const pages: HeaderPage[] = read.tabs
    .filter((tab) => tab.headers.some((header) => header.trim()))
    .map((tab) => ({ id: tab.title, title: tab.title, headers: tab.headers }));
  const grouped = groupHeaderPages(pages);
  const { groups, usedAi } = await enrichGroupsWithAi(grouped, allowAi);
  return {
    sourceKind: "sheet",
    sourceLabel: read.title || spreadsheetId,
    spreadsheetId,
    groups,
    usedAi,
    usedVision: false,
  };
}

export function xlsxHeaderPages(bytes: Uint8Array): HeaderPage[] {
  const book = XLSX.read(bytes, { type: "array" });
  return book.SheetNames.map((name) => {
    const sheet = book.Sheets[name];
    if (!sheet) return { id: name, title: name, headers: [] as string[] };
    const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: "", raw: false }) as string[][];
    const headers = (rows[0] ?? []).map((cell) => String(cell ?? ""));
    return { id: name, title: name, headers };
  }).filter((page) => page.headers.some((header) => header.trim()));
}

export async function previewXlsx(bytes: Uint8Array, fileName: string, allowAi: boolean): Promise<ImportPreview> {
  const pages = xlsxHeaderPages(bytes);
  const grouped = groupHeaderPages(pages);
  const { groups, usedAi } = await enrichGroupsWithAi(grouped, allowAi);
  return {
    sourceKind: "xlsx",
    sourceLabel: fileName,
    groups,
    usedAi,
    usedVision: false,
  };
}

export async function collectDocumentHeaderPages(
  bytes: Uint8Array,
  fileName: string,
): Promise<{ pages: HeaderPage[]; usedVision: boolean; note?: string }> {
  let pages: HeaderPage[] = [];
  let usedVision = false;
  let note: string | undefined;

  const format = anydocFormatFromFileName(fileName);
  if (format) {
    try {
      const markdown = await toMarkdownBytes(bytes, format);
      pages = pagesFromTables(parseMarkdownTableBlocks(markdown), "doc");
    } catch {
      pages = [];
    }
  }

  if (pages.length === 0 || pages.every((page) => page.headers.length < 2)) {
    const vision = await headersFromVision(bytes, fileName);
    if (vision.pages.length > 0) pages = vision.pages;
    usedVision = vision.usedVision;
    note = vision.note;
  } else {
    const weak = pages.every((page) => page.headers.filter((header) => header.trim()).length < 2);
    if (weak) {
      const vision = await headersFromVision(bytes, fileName);
      if (vision.pages.length > 0) {
        pages = vision.pages;
        usedVision = true;
      }
    }
  }

  if (pages.length === 0) {
    const fallback = await convertWithGoogleVision(bytes, fileName);
    usedVision = usedVision || Boolean(fallback);
    note = fallback?.note || note || "ไม่พบหัวตาราง";
  }

  return { pages, usedVision, note };
}

export async function previewImportFiles(
  kind: "xlsx" | "pdf" | "image",
  files: { bytes: Uint8Array; name: string }[],
  allowAi: boolean,
): Promise<ImportPreview> {
  const merged: HeaderPage[] = [];
  let usedVision = false;
  let note: string | undefined;
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index]!;
    if (kind === "xlsx") {
      merged.push(...prefixPages(xlsxHeaderPages(file.bytes), index, file.name));
      continue;
    }
    const collected = await collectDocumentHeaderPages(file.bytes, file.name);
    usedVision ||= collected.usedVision;
    note = collected.note ?? note;
    merged.push(...prefixPages(collected.pages, index, file.name));
  }
  const grouped = groupHeaderPages(merged);
  const { groups, usedAi } = await enrichGroupsWithAi(grouped, allowAi);
  const label = files.length === 1 ? (files[0]?.name ?? "ไฟล์") : `${files.length} ไฟล์`;
  return {
    sourceKind: kind,
    sourceLabel: label,
    groups,
    usedAi,
    usedVision,
    note: groups.length === 0 ? note || "ไม่พบหัวตาราง" : note,
  };
}

async function headersFromVision(bytes: Uint8Array, fileName: string): Promise<{ pages: HeaderPage[]; usedVision: boolean; note?: string }> {
  if (!visionConfigured()) {
    return { pages: [], usedVision: false, note: "ตั้ง GOOGLE_VISION_API_KEY เพื่ออ่าน PDF สแกนหรือรูป" };
  }
  const lower = fileName.toLowerCase();
  const imageBytes = lower.endsWith(".pdf") ? await pdfFirstPagePng(bytes) : bytes;
  const read = await visionDocumentRead(imageBytes);
  const markdown = markdownTableFromWords(read.words);
  const tables = parseMarkdownTableBlocks(markdown);
  if (tables.length > 0) {
    return { pages: pagesFromTables(tables, "vision"), usedVision: true };
  }
  const line = read.text
    .split(/\r?\n/)
    .map((item) => item.trim())
    .find((item) => item.length > 0);
  if (line) {
    const headers = line.split(/\s{2,}|\t|,|;|\|/).map((cell) => cell.trim()).filter(Boolean);
    if (headers.length >= 2) {
      return {
        pages: [{ id: "vision-1", title: "Vision", headers }],
        usedVision: true,
      };
    }
  }
  return { pages: [], usedVision: true, note: "Vision อ่านหัวตารางไม่ได้" };
}

export async function previewPdfOrImage(
  bytes: Uint8Array,
  fileName: string,
  kind: "pdf" | "image",
  allowAi: boolean,
): Promise<ImportPreview> {
  const { pages, usedVision, note } = await collectDocumentHeaderPages(bytes, fileName);
  const grouped = groupHeaderPages(pages);
  const { groups, usedAi } = await enrichGroupsWithAi(grouped, allowAi);
  return {
    sourceKind: kind,
    sourceLabel: fileName,
    groups,
    usedAi,
    usedVision,
    note: groups.length === 0 ? note || "ไม่พบหัวตาราง" : note,
  };
}
