import { assignDocumentFacts } from "@/lib/draft";
import { bufferToBase64 } from "@/lib/hash";
import { chooseProcurementParse, preferProcurementParse } from "@/lib/ocr/choose-parse";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import { markdownTableFromWords, type PlacedWord } from "@/lib/ocr/vision-layout";
import { draftHasQuoteData } from "@/lib/quote-data-key";
import { presentDocumentFields } from "@/lib/parse/document-facts";
import { VISION_LOGIN_NOTE } from "@/lib/ocr/vision-login-copy";
import type { DraftDocument } from "@/types/procurement";

/** Scanned PDF: server raster (pdf-to-img) often fails on Vercel; the browser canvas already works. */
export function pdfDraftNeedsBrowserVision(fileName: string, drafts: DraftDocument[]): boolean {
  return fileName.toLowerCase().endsWith(".pdf") && drafts.length === 1 && !draftHasQuoteData(drafts[0]!);
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality));
}

export type VisionOcrPayload = { text?: string; words?: PlacedWord[] };

/** Apply Vision plain text + word layout; merge with an earlier Paddle/Tesseract read when present. */
export function applyVisionResponseToDraft(
  draft: DraftDocument,
  data: VisionOcrPayload,
  priorPlainText?: string,
): boolean {
  if (!data.text?.trim()) return false;
  const vision = chooseProcurementParse(data.text, markdownTableFromWords(data.words ?? []));
  const parsed = priorPlainText?.trim()
    ? preferProcurementParse(parseProcurementMarkdown(priorPlainText), vision)
    : vision;
  draft.lines = parsed.lines;
  draft.note = parsed.lines.length > 0 ? "อ่านด้วย Vision" : "อ่านข้อความได้แต่จับรายการไม่ครบ กรอกเองได้";
  if (parsed.meta.supplierName) draft.supplierName = parsed.meta.supplierName;
  if (parsed.meta.docNumber) draft.docNumber = parsed.meta.docNumber;
  if (parsed.meta.docDate) draft.docDate = parsed.meta.docDate;
  if (parsed.meta.statedTotal && parsed.meta.statedTotal !== "0") draft.statedTotal = parsed.meta.statedTotal;
  if (parsed.meta.docType) draft.docType = parsed.meta.docType;
  if (parsed.meta.vatMode) draft.vatMode = parsed.meta.vatMode;
  if (parsed.meta.billDiscount && parsed.meta.billDiscount !== "0") draft.billDiscount = parsed.meta.billDiscount;
  assignDocumentFacts(draft, {
    ...presentDocumentFields(parsed.meta, parsed.payments),
    sellerListedOffices: parsed.meta.sellerListedOffices,
  });
  return draftHasQuoteData(draft) || (draft.statedTotal.trim() !== "" && draft.statedTotal !== "0");
}

/** Render page 1 in the browser and read it with Vision, including word layout. */
export async function fillScannedPdfInBrowser(
  draft: DraftDocument,
  bytes: ArrayBuffer,
  signal?: AbortSignal,
): Promise<boolean> {
  const { renderPdfPageCanvas } = await import("@/lib/pdf/client-render");
  const { canvas } = await renderPdfPageCanvas(bytes.slice(0), 1, 2);
  const blob = (await canvasBlob(canvas, "image/jpeg", 0.92)) ?? (await canvasBlob(canvas, "image/png"));
  if (!blob) return false;
  const response = await fetch("/api/ocr/vision", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ consent: { ocr: true }, dataBase64: bufferToBase64(await blob.arrayBuffer()) }),
    signal,
  });
  const data = (await response.json().catch(() => ({}))) as VisionOcrPayload & { error?: string };
  if (!response.ok) {
    draft.note = response.status === 401 ? VISION_LOGIN_NOTE : (data.error ?? draft.note);
    return false;
  }
  return applyVisionResponseToDraft(draft, data);
}
