import { fillDraftFromAnydoc } from "@/lib/anydoc/ingest-document";

async function localOcr() {
  return import("@/lib/ocr/browser-ocr");
}
import { bufferToBase64, sha256Hex } from "@/lib/hash";
import { isAnydocFileName } from "@/lib/anydoc/formats-client";
import { assignDocumentFacts, emptyDraft, readLine } from "@/lib/draft";
import { compressImage } from "@/lib/image";
import { deleteQueueItem, getQueueItem, listQueue, putQueueItem, queueId } from "@/lib/offline/db";
import { imageCaptureReadTrusted } from "@/lib/ocr/extraction-quality";
import { applyVisionResponseToDraft } from "@/lib/ocr/scanned-pdf-client";
import type { PlacedWord } from "@/lib/ocr/vision-layout";
import { draftHasIssuableLines } from "@/lib/quote-data-key";
import { parseTabular } from "@/lib/parse/tabular";
import { VISION_LOGIN_NOTE, visionRequiresLogin } from "@/lib/ocr/vision-login-copy";
import type { AiConsent } from "@/types/procurement";
import { IMPORT_FILE_BYTES_MAX } from "@/lib/import/limits";
import type { DraftDocument, SourceKind } from "@/types/procurement";

async function tableRows(bytes: ArrayBuffer): Promise<string[][]> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(bytes, { type: "array" });
  const name = workbook.SheetNames[0];
  if (!name) return [];
  const sheet = workbook.Sheets[name];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
  });
  return rows.map((row) => row.map((cell) => String(cell ?? "")));
}

export type IngestContext = {
  accountId: string;
  online: boolean;
  consent: AiConsent;
  signedIn: boolean;
  visionConfigured: boolean;
};

export type IngestResult =
  | { ok: true; id: string; ids: string[]; existing: boolean; duplicate: boolean; removedQueueIds: string[] }
  | { ok: false; message: string };

async function pruneBrokenSameFileCopies(accountId: string, baseHash: string, keepId: string): Promise<string[]> {
  const keep = await getQueueItem(keepId);
  if (!keep || !draftHasIssuableLines(keep.draft)) return [];
  const removed: string[] = [];
  for (const row of await listQueue(accountId)) {
    if (row.id === keepId) continue;
    const sameFile = row.hash === baseHash || row.hash.startsWith(`${baseHash}:`);
    if (!sameFile || draftHasIssuableLines(row.draft)) continue;
    await deleteQueueItem(row.id);
    removed.push(row.id);
  }
  return removed;
}

export async function ingestCaptureFile(
  file: File,
  source: SourceKind,
  ctx: IngestContext,
  onStep?: (step: string) => void,
  signal?: AbortSignal,
): Promise<IngestResult> {
  const step = (label: string) => {
    throwIfAborted(signal);
    onStep?.(label);
  };
  step("เตรียมไฟล์");
  let blob: Blob = file;
  let mime = file.type || "application/octet-stream";
  if (mime.startsWith("image/") || source === "camera" || source === "image") {
    step("ย่อขนาดรูป");
    try {
      const compressed = await compressImage(file);
      blob = compressed.blob;
      mime = compressed.mediaType;
      source = source === "camera" ? "camera" : "image";
    } catch {
      return { ok: false, message: "เปิดรูปไม่ได้ ลอง JPG หรือ PNG" };
    }
  }
  if (blob.size > IMPORT_FILE_BYTES_MAX) return { ok: false, message: "ไฟล์ใหญ่เกิน 8MB" };
  const bytes = await blob.arrayBuffer();
  const hash = await sha256Hex(bytes);
  const id = queueId(ctx.accountId, hash);
  const existing = await getQueueItem(id);
  const separateCopy = Boolean(existing && draftHasIssuableLines(existing.draft));
  const draft: DraftDocument = emptyDraft(hash, source, separateCopy ? undefined : existing?.draft.docId);
  let drafts: DraftDocument[] = [draft];
  const image = mime.startsWith("image/") || source === "camera" || source === "image";
  let readImage = false;
  let paddleMarkdown = "";
  if (shouldTryServerPaddleOcr(image, ctx.online, ctx.signedIn) && typeof window !== "undefined") {
    step("อ่านข้อความ (PaddleOCR)");
    try {
      const response = await fetch("/api/ocr/paddle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataBase64: bufferToBase64(bytes) }),
        signal,
      });
      const data = (await response.json().catch(() => ({}))) as { text?: string };
      if (response.ok && data.text?.trim()) {
        paddleMarkdown = data.text.trim();
        const ocr = await localOcr();
        ocr.ingestProcurementOcrText(draft, paddleMarkdown);
        if (imageCaptureReadTrusted(draft)) {
          readImage = true;
          draft.note = "อ่านด้วย PaddleOCR";
        }
      }
    } catch {
      throwIfAborted(signal);
      if (!paddleMarkdown) draft.note = "";
    }
  }
  if (image && ctx.consent.ocr && !readImage && ctx.online && typeof window !== "undefined") {
    if (visionRequiresLogin(ctx.visionConfigured, ctx.signedIn)) {
      draft.note = VISION_LOGIN_NOTE;
    } else {
      step("อ่านข้อความ (Vision)");
      try {
        const response = await fetch("/api/ocr/vision", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ consent: { ocr: true }, dataBase64: bufferToBase64(bytes) }),
          signal,
        });
        const data = (await response.json().catch(() => ({}))) as {
          text?: string;
          words?: PlacedWord[];
          error?: string;
        };
        if (response.status === 401) draft.note = VISION_LOGIN_NOTE;
        else if (response.ok && applyVisionResponseToDraft(draft, data, paddleMarkdown || undefined)) {
          readImage = true;
        }
      } catch {
        throwIfAborted(signal);
        draft.note = "";
      }
    }
  }
  if (image && !readImage && !paddleMarkdown && typeof window !== "undefined") {
    step("อ่านข้อความในเครื่อง");
    try {
      const ocr = await localOcr();
      const text = await ocr.recognizeImageLocally(blob);
      ocr.ingestProcurementOcrText(draft, text);
      if (text.trim()) paddleMarkdown = paddleMarkdown || text.trim();
      readImage = imageCaptureReadTrusted(draft);
    } catch {
      draft.note = "อ่านในเครื่องไม่สำเร็จ";
    }
  }
  if (readImage || image) {
    if (image && !readImage) {
      if (visionRequiresLogin(ctx.visionConfigured, ctx.signedIn)) draft.note = VISION_LOGIN_NOTE;
      else if (!draft.note) draft.note = "อ่านใบเสร็จไม่ได้ กรอกเองได้";
    }
  } else if (isAnydocFileName(file.name)) {
    if (!ctx.online && (source === "xlsx" || source === "csv")) {
      step("อ่านตารางในไฟล์");
      const parsed = parseTabular(await tableRows(bytes));
      draft.lines = parsed.lines;
      draft.note = parsed.warnings.join(" ");
    } else {
      step("แปลงเอกสาร");
      drafts = await fillDraftFromAnydoc(draft, bytes, file.name, ctx.online, ctx.consent.ocr);
      if (ctx.consent.ocr && ctx.online && typeof window !== "undefined") {
        const { fillScannedPdfInBrowser, pdfDraftNeedsBrowserVision } = await import("@/lib/ocr/scanned-pdf-client");
        if (pdfDraftNeedsBrowserVision(file.name, drafts)) {
          if (visionRequiresLogin(ctx.visionConfigured, ctx.signedIn)) {
            drafts[0]!.note = VISION_LOGIN_NOTE;
          } else {
            step("อ่านข้อความ (Vision)");
            await fillScannedPdfInBrowser(drafts[0]!, bytes, signal);
          }
        }
      }
    }
  } else if (!ctx.consent.ocr) {
    draft.note = "ปิดอ่านรูปด้วย AI เปิดสวิตช์แล้วส่งใหม่ หรือกรอกเอง";
  } else if (!ctx.online) {
    draft.note = "ออฟไลน์ จะอ่านรูปเมื่อเชื่อมต่อ";
  } else if (visionRequiresLogin(ctx.visionConfigured, ctx.signedIn)) {
    draft.note = VISION_LOGIN_NOTE;
  } else {
    step("อ่านด้วย AI");
    const response = await fetch("/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        consent: { ocr: true },
        mediaType: "image/jpeg",
        dataBase64: bufferToBase64(bytes),
      }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
      supplierName?: string;
      docType?: "quote" | "bill";
      docNumber?: string;
      vatMode?: DraftDocument["vatMode"];
      billDiscount?: string;
      statedTotal?: string;
      lines?: { name: string; quantity: string; unit: string; amount: string; freeQuantity?: string }[];
    };
    if (!response.ok) {
      draft.note =
        response.status === 401 ? VISION_LOGIN_NOTE : (data.error ?? "อ่านรูปไม่สำเร็จ");
    }
    else {
      draft.supplierName = data.supplierName ?? "";
      draft.docType = data.docType ?? "bill";
      draft.docNumber = data.docNumber ?? "";
      draft.vatMode = data.vatMode ?? draft.vatMode;
      draft.billDiscount = data.billDiscount ?? "0";
      draft.statedTotal = data.statedTotal ?? "0";
      draft.lines = (data.lines ?? []).map((line, index) => readLine(line, `ocr-${index + 1}`));
      assignDocumentFacts(draft, data as Partial<DraftDocument>);
    }
  }

  step("บันทึกลงคิว");
  throwIfAborted(signal);
  const ids: string[] = [];
  const bundled = drafts.length > 1;
  for (let index = 0; index < drafts.length; index++) {
    const part = drafts[index]!;
    const partHash = bundled ? `${hash}:${index}` : separateCopy ? `${hash}:${crypto.randomUUID()}` : hash;
    const partId = queueId(ctx.accountId, partHash);
    part.contentHash = partHash;
    await putQueueItem({
      id: partId,
      accountId: ctx.accountId,
      hash: partHash,
      status: "queued",
      fileName: file.name,
      mimeType: mime,
      blob,
      previewBlob: blob,
      draft: part,
      updatedAt: new Date().toISOString(),
    });
    ids.push(partId);
  }
  if (bundled && !separateCopy) await deleteQueueItem(id);
  const keepId = ids[0] ?? id;
  const removedQueueIds = await pruneBrokenSameFileCopies(ctx.accountId, hash, keepId);
  return { ok: true, id: keepId, ids, existing: false, duplicate: false, removedQueueIds };
}

export function sourceFromFileName(name: string): SourceKind {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".csv")) return "csv";
  if (/\.(xlsx|xls|xlsm|xlsb|ods)$/.test(lower)) return "xlsx";
  if (isAnydocFileName(name)) return "document";
  return "image";
}

export type CaptureBatchItemError = { fileName: string; message: string };

export type CaptureBatchResult = {
  ids: string[];
  removedQueueIds: string[];
  errors: CaptureBatchItemError[];
  duplicates: string[];
  cancelled?: boolean;
};

/** ส่วนของช่วงไฟล์นี้เมื่อถึงขั้นนั้น — ไฟล์จบคือ 1 */
const CAPTURE_STEP_FRACTION: Record<string, number> = {
  "เตรียมไฟล์": 0.12,
  "ย่อขนาดรูป": 0.22,
  "อ่านข้อความ (PaddleOCR)": 0.4,
  "อ่านข้อความ (Vision)": 0.62,
  "อ่านข้อความในเครื่อง": 0.62,
  "อ่านตารางในไฟล์": 0.5,
  "แปลงเอกสาร": 0.55,
  "อ่านด้วย AI": 0.7,
  "บันทึกลงคิว": 0.9,
};

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("ยกเลิก", "AbortError");
}

export type CaptureBatchProgress = {
  index: number;
  total: number;
  percent: number;
  fileName: string;
  status: "processing" | "done" | "error" | "cancelling";
  /** ขั้นตอนปัจจุบันของไฟล์นี้ */
  step?: string;
  /** จำกัดเป้าช้าๆ ระหว่างรอ API — แถบจะคืบหน้าเองโดยไม่กระโดดเลข */
  creepCap?: number;
};

export async function ingestCaptureFiles(
  files: File[],
  ctx: IngestContext,
  onProgress?: (progress: CaptureBatchProgress) => void,
  signal?: AbortSignal,
): Promise<CaptureBatchResult> {
  const ids: string[] = [];
  const removedQueueIds: string[] = [];
  const errors: CaptureBatchItemError[] = [];
  const duplicates: string[] = [];
  const total = files.length;
  for (let index = 0; index < files.length; index++) {
    if (signal?.aborted) return { ids, removedQueueIds, errors, duplicates, cancelled: true };
    const file = files[index]!;
    const reportStep = (step: string) => {
      const fraction = CAPTURE_STEP_FRACTION[step] ?? 0.15;
      const percent = total > 0 ? Math.round(((index + fraction) / total) * 100) : 0;
      onProgress?.({
        index,
        total,
        percent: Math.min(99, percent),
        fileName: file.name,
        status: "processing",
        step,
      });
    };
    reportStep("เตรียมไฟล์");
    let result: IngestResult;
    try {
      result = await ingestCaptureFile(file, sourceFromFileName(file.name), ctx, reportStep, signal);
    } catch (error) {
      if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) {
        return { ids, removedQueueIds, errors, duplicates, cancelled: true };
      }
      throw error;
    }
    if (result.ok) {
      ids.push(...result.ids);
      removedQueueIds.push(...result.removedQueueIds);
      if (result.duplicate) duplicates.push(file.name);
    } else errors.push({ fileName: file.name, message: result.message });
    const lastFile = index === files.length - 1;
    onProgress?.({
      index,
      total,
      percent: total > 0 ? Math.round(((index + 1) / total) * 100) : 100,
      fileName: file.name,
      status: lastFile ? (result.ok ? "done" : "error") : "processing",
      step: result.ok ? "เสร็จแล้ว" : "ไม่สำเร็จ",
    });
  }
  return { ids, removedQueueIds: [...new Set(removedQueueIds)], errors, duplicates };
}

export function shouldTryServerPaddleOcr(image: boolean, online: boolean, signedIn: boolean): boolean {
  return image && online && signedIn;
}

export function mergeQueueIdsAfterIngest(queueIds: string[], added: string[], removed: string[]): string[] {
  const drop = new Set(removed);
  const next = queueIds.filter((id) => !drop.has(id));
  for (const id of added) {
    if (!next.includes(id)) next.push(id);
  }
  return next;
}

export function captureBatchMessage(result: CaptureBatchResult): string {
  const count = result.ids.length;
  const failed = result.errors.length;
  if (count > 0 && failed === 0) {
    return count === 1 ? "" : `อัปโหลด ${count} ไฟล์ในคิวแล้ว`;
  }
  if (count === 0 && failed > 0) {
    return result.errors.map((item) => `${item.fileName}: ${item.message}`).join(" ");
  }
  const failNames = result.errors.map((item) => item.fileName).join(", ");
  return `สำเร็จ ${count} ไฟล์ ไม่สำเร็จ ${failed} (${failNames})`;
}