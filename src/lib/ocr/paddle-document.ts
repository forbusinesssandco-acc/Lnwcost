import type { DocumentConvertResult } from "@/lib/anydoc/convert";
import { parseProcurementDocuments } from "@/lib/parse/procurement-markdown";
import { presentDocumentFields } from "@/lib/parse/document-facts";
import { pdfFirstPagePng } from "@/lib/ocr/pdf-page-image";
import { paddleOcrAvailable, readPaddleImageBytes } from "@/lib/ocr/paddle-server";

function toConvertResult(parsed: ReturnType<typeof parseProcurementDocuments>[number]): DocumentConvertResult {
  const note =
    parsed.lines.length > 0
      ? "ดึงรายการด้วย PaddleOCR"
      : parsed.meta.supplierName
        ? "ดึงหัวใบด้วย PaddleOCR"
        : "อ่านข้อความได้แต่จับรายการไม่ครบ กรอกเองได้";
  return {
    lines: parsed.lines,
    warnings: parsed.warnings,
    note,
    supplierName: parsed.meta.supplierName || undefined,
    docNumber: parsed.meta.docNumber || undefined,
    docDate: parsed.meta.docDate || undefined,
    statedTotal: parsed.meta.statedTotal !== "0" ? parsed.meta.statedTotal : undefined,
    docType: parsed.meta.docType,
    vatMode: parsed.meta.vatMode,
    billDiscount: parsed.meta.billDiscount !== "0" ? parsed.meta.billDiscount : undefined,
    ...presentDocumentFields(parsed.meta, parsed.payments),
    ...(parsed.meta.sellerListedOffices?.length ? { sellerListedOffices: parsed.meta.sellerListedOffices } : {}),
  };
}

/** หน้าแรกของ PDF สแกน → PaddleOCR บนเซิร์ฟเวอร์ (ไม่ใช้ Google Vision). */
export async function convertWithPaddlePdf(bytes: Uint8Array): Promise<DocumentConvertResult | null> {
  if (!paddleOcrAvailable()) return null;
  try {
    const imageBytes = await pdfFirstPagePng(bytes);
    const text = (await readPaddleImageBytes(imageBytes, "png")).trim();
    if (!text) return null;
    const documents = parseProcurementDocuments(text).map((parsed) => toConvertResult(parsed));
    const base = documents[0];
    if (!base) return null;
    if (documents.length > 1) return { ...base, documents };
    return base;
  } catch {
    return null;
  }
}