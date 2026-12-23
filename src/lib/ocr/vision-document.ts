import { visionDocumentRead, VisionNotConfiguredError } from "@/lib/ocr/google-vision";
import { markdownTableFromWords } from "@/lib/ocr/vision-layout";
import { chooseProcurementParse } from "@/lib/ocr/choose-parse";
import { pdfFirstPagePng } from "@/lib/ocr/pdf-page-image";
import type { DocumentConvertResult } from "@/lib/anydoc/convert";
import { presentDocumentFields } from "@/lib/parse/document-facts";

export function visionConfigured(): boolean {
  return Boolean(process.env.GOOGLE_VISION_API_KEY?.trim());
}

export async function convertWithGoogleVision(bytes: Uint8Array, fileName: string): Promise<DocumentConvertResult | null> {
  if (!visionConfigured()) return null;
  try {
    const lower = fileName.toLowerCase();
    const imageBytes = lower.endsWith(".pdf") ? await pdfFirstPagePng(bytes) : bytes;
    const read = await visionDocumentRead(imageBytes);
    const text = read.text;
    if (!text && read.words.length === 0) {
      return {
        lines: [],
        warnings: [],
        note: "Vision อ่านข้อความไม่ได้ ลองรูปชัดขึ้นหรือกรอกเอง",
      };
    }
    const parsed = chooseProcurementParse(text, markdownTableFromWords(read.words));
    const note =
      parsed.lines.length > 0
        ? "ดึงรายการด้วย Vision"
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
      ...presentDocumentFields(parsed.meta, parsed.payments),
      ...(parsed.meta.sellerListedOffices?.length ? { sellerListedOffices: parsed.meta.sellerListedOffices } : {}),
    };
  } catch (error) {
    if (error instanceof VisionNotConfiguredError) return null;
    return {
      lines: [],
      warnings: [],
      note: error instanceof Error ? error.message : "Vision ล้มเหลว",
    };
  }
}