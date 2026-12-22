import { createHash } from "node:crypto";
import { convertDocumentBytes, type DocumentConvertResult } from "@/lib/anydoc/convert";
import { extractBillFromImage } from "@/lib/ai/provider";
import { assignDocumentFacts, emptyDraft } from "@/lib/draft";
import { groupHeaderPages, mappedFieldIndexes, mappingReady, type MapSection } from "@/lib/import/column-map";
import { commitGoogleSheetImport, commitXlsxImport } from "@/lib/import/commit-source";
import { readSpreadsheetHeaderRows, syncRecords } from "@/lib/sheets/google";
import { preflightCapturedDraft } from "@/lib/sheets/captured-draft-preflight";
import { type SyncRecords } from "@/lib/sheets/rows";
import type { DraftDocument, SourceKind } from "@/types/procurement";

function applyConverted(draft: DraftDocument, data: DocumentConvertResult): void {
  draft.lines = data.lines ?? [];
  draft.note = data.note ?? "";
  if (data.supplierName) draft.supplierName = data.supplierName;
  if (data.docNumber) draft.docNumber = data.docNumber;
  if (data.docDate) draft.docDate = data.docDate;
  if (data.statedTotal) draft.statedTotal = data.statedTotal;
  if (data.docType) draft.docType = data.docType;
  assignDocumentFacts(draft, data);
}

export async function draftsFromFile(
  bytes: Uint8Array,
  fileName: string,
  kind: "xlsx" | "pdf" | "image",
  mediaType = "image/jpeg",
): Promise<DraftDocument[]> {
  const hash = createHash("sha256").update(bytes).digest("hex");
  const source: SourceKind = kind === "xlsx" ? "xlsx" : kind === "pdf" ? "pdf" : "image";
  if (kind === "image") {
    const extracted = await extractBillFromImage(bytes, mediaType || "image/jpeg");
    const draft = emptyDraft(hash, source);
    applyConverted(draft, {
      lines: extracted.lines.map((line, index) => ({
        rowId: `img-${index + 1}`,
        name: line.name,
        quantity: line.quantity,
        unit: line.unit,
        amount: line.amount,
        freeQuantity: line.freeQuantity ?? "0",
        isFreeGift: false,
        sku: line.sku,
        spec: line.spec,
        unitPrice: line.unitPrice,
        lineDiscount: line.lineDiscount,
        vatRate: line.vatRate,
      })),
      warnings: [],
      note: "",
      supplierName: extracted.supplierName,
      docNumber: extracted.docNumber,
      docDate: extracted.docDate,
      statedTotal: extracted.statedTotal,
      docType: extracted.docType,
      payments: extracted.payments.map((payment, index) => ({
        rowId: `pay-${index + 1}`,
        bankName: payment.bankName,
        accountType: payment.accountType,
        accountNumber: payment.accountNumber,
        accountName: payment.accountName,
      })),
    });
    return [draft];
  }
  const converted = await convertDocumentBytes(bytes, fileName);
  const parts = converted.documents && converted.documents.length > 1 ? converted.documents : [converted];
  return parts.map((part, index) => {
    const draft = emptyDraft(index === 0 ? hash : `${hash}:${index}`, source);
    applyConverted(draft, part);
    return draft;
  });
}

function readyRecords(drafts: DraftDocument[], createdBy: string): { records: SyncRecords[]; blocked: string[] } {
  const records: SyncRecords[] = [];
  const blocked: string[] = [];
  const now = new Date().toISOString();
  for (const draft of drafts) {
    const prepared = preflightCapturedDraft(draft, "import", { createdBy, now });
    if (!prepared.ok) {
      blocked.push(prepared.error);
      continue;
    }
    if (prepared.records) records.push(prepared.records);
  }
  return { records, blocked };
}

export async function importDrafts(options: {
  token: string;
  spreadsheetId: string;
  createdBy: string;
  drafts: DraftDocument[];
}): Promise<{ written: number; skipped: number; failed: number; blocked: string[] }> {
  const { records, blocked } = readyRecords(options.drafts, options.createdBy);
  if (records.length === 0) return { written: 0, skipped: 0, failed: 0, blocked };
  const results = await syncRecords(options.token, options.spreadsheetId, records, options.createdBy);
  let written = 0;
  let skipped = 0;
  let failed = 0;
  for (const result of results) {
    if (!result.ok) failed += 1;
    else if (result.unchanged) skipped += 1;
    else written += 1;
  }
  return { written, skipped, failed, blocked };
}

/** Sheet link: write mapped columns into the destination only. The source workbook is read, never updated. */
export async function importSheetMapped(options: {
  token: string;
  sourceSpreadsheetId: string;
  destSpreadsheetId: string;
  createdBy: string;
  groups: { pageTitles: string[]; fields: { field: string; sourceIndex: number; section: MapSection }[] }[];
}): Promise<{ written: number; skipped: number; failed: number; blocked: string[] }> {
  let written = 0;
  let skipped = 0;
  let failed = 0;
  let used = false;
  for (const group of options.groups) {
    const fields = group.fields.filter((field) => field.section);
    if (!fields.some((field) => field.field === "supplier_name" || field.field === "doc_number")) continue;
    if (group.pageTitles.length === 0) continue;
    used = true;
    const result = await commitGoogleSheetImport({
      token: options.token,
      sourceSpreadsheetId: options.sourceSpreadsheetId,
      destSpreadsheetId: options.destSpreadsheetId,
      createdBy: options.createdBy,
      mapping: { pageIds: group.pageTitles, pageTitles: group.pageTitles, fields },
    });
    written += result.written;
    skipped += result.skipped;
    failed += result.failed;
  }
  if (!used) return { written: 0, skipped: 0, failed: 0, blocked: ["เลือกชื่อซัพพลายเออร์หรือเลขที่ใบอย่างน้อยหนึ่งช่อง"] };
  return { written, skipped, failed, blocked: [] };
}

export async function importXlsxMapped(options: {
  token: string;
  bytes: Uint8Array;
  destSpreadsheetId: string;
  createdBy: string;
  groups: { pageTitles: string[]; fields: { field: string; sourceIndex: number; section: MapSection }[] }[];
}): Promise<{ written: number; skipped: number; failed: number; blocked: string[] }> {
  let written = 0;
  let skipped = 0;
  let failed = 0;
  let used = false;
  for (const group of options.groups) {
    const fields = group.fields.filter((field) => field.section);
    if (!fields.some((field) => field.field === "supplier_name" || field.field === "doc_number")) continue;
    if (group.pageTitles.length === 0) continue;
    used = true;
    const result = await commitXlsxImport({
      bytes: options.bytes,
      token: options.token,
      destSpreadsheetId: options.destSpreadsheetId,
      createdBy: options.createdBy,
      mapping: { pageIds: group.pageTitles, pageTitles: group.pageTitles, fields },
    });
    written += result.written;
    skipped += result.skipped;
    failed += result.failed;
  }
  if (!used) {
    return { written: 0, skipped: 0, failed: 0, blocked: ["เลือกชื่อซัพพลายเออร์หรือเลขที่ใบอย่างน้อยหนึ่งช่อง"] };
  }
  return { written, skipped, failed, blocked: [] };
}

/** Sheet link: map headers with the dictionary only, then read every mapped column. */
export async function importSheetWithoutPrompt(options: {
  token: string;
  sourceSpreadsheetId: string;
  destSpreadsheetId: string;
  createdBy: string;
}): Promise<{ written: number; skipped: number; failed: number; blocked: string[] }> {
  const headers = await readSpreadsheetHeaderRows(options.token, options.sourceSpreadsheetId);
  const groups = groupHeaderPages(
    headers.tabs
      .filter((tab) => tab.headers.some((cell) => cell.trim()))
      .map((tab) => ({ id: tab.title, title: tab.title, headers: tab.headers })),
  );
  let written = 0;
  let skipped = 0;
  let failed = 0;
  let used = false;
  for (const group of groups) {
    if (!mappingReady(group.pairs)) continue;
    used = true;
    const result = await commitGoogleSheetImport({
      token: options.token,
      sourceSpreadsheetId: options.sourceSpreadsheetId,
      destSpreadsheetId: options.destSpreadsheetId,
      createdBy: options.createdBy,
      mapping: {
        pageIds: group.pages.map((page) => page.id),
        pageTitles: group.pages.map((page) => page.title),
        fields: mappedFieldIndexes(group.pairs),
      },
    });
    written += result.written;
    skipped += result.skipped;
    failed += result.failed;
  }
  if (!used) return { written: 0, skipped: 0, failed: 0, blocked: ["อ่านชื่อคอลัมน์ไม่ตรงกับใบหรือรายการสินค้า"] };
  return { written, skipped, failed, blocked: [] };
}
