import { assignDocumentFacts } from "@/lib/draft";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import { parseReceiptText } from "@/lib/ocr/receipt-text";
import type { DraftDocument, DraftLine } from "@/types/procurement";

type TessWorker = {
  recognize: (image: Blob) => Promise<{ data: { text: string } }>;
  terminate: () => Promise<unknown>;
};

let workerPromise: Promise<TessWorker> | null = null;

async function worker(): Promise<TessWorker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      return createWorker("tha", 1, {
        workerPath: "/ocr/worker.min.js",
        corePath: "/ocr/core",
        langPath: "/ocr/lang",
        workerBlobURL: false,
      });
    })().catch((error: unknown) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

/** Thai + English OCR in the browser. Language files stay on this origin. */
export async function recognizeImageLocally(image: Blob): Promise<string> {
  if (typeof window === "undefined") return "";
  const engine = await worker();
  const result = await engine.recognize(image);
  return result.data.text ?? "";
}

export function applyOcrText(draft: DraftDocument, text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const receipt = parseReceiptText(trimmed);
  const parsed = parseProcurementMarkdown(trimmed);
  const receiptWins = receipt.lines.length > 0 && receipt.statedTotal !== "0";
  const lines: DraftLine[] = receiptWins ? receipt.lines : parsed.lines;
  const supplierName = (receiptWins ? receipt.supplierName : parsed.meta.supplierName).trim() || receipt.supplierName;
  const statedTotal = receiptWins ? receipt.statedTotal : parsed.meta.statedTotal !== "0" ? parsed.meta.statedTotal : receipt.statedTotal;
  const docNumber = (receiptWins ? receipt.docNumber : parsed.meta.docNumber).trim() || receipt.docNumber;
  if (!supplierName && lines.length === 0 && statedTotal === "0") {
    draft.note = "อ่านในเครื่องได้แต่จับรายการไม่ครบ กรอกเองได้";
    return false;
  }
  if (supplierName) draft.supplierName = supplierName;
  if (docNumber) draft.docNumber = docNumber;
  if (parsed.meta.docDate) draft.docDate = parsed.meta.docDate;
  if (parsed.meta.docType) draft.docType = parsed.meta.docType;
  if (receiptWins) draft.vatMode = "none";
  else if (parsed.meta.vatMode) draft.vatMode = parsed.meta.vatMode;
  if (statedTotal !== "0") draft.statedTotal = statedTotal;
  if (receipt.supplierAddress && !parsed.meta.customerAddress && !parsed.meta.customerName) {
    draft.sellerAddress = receipt.supplierAddress;
  }
  draft.lines = lines;
  assignDocumentFacts(draft, parsed.meta);
  draft.note = lines.length > 0 ? "อ่านในเครื่อง" : "อ่านในเครื่องได้บางส่วน กรอกที่เหลือได้";
  return true;
}
