import { visionDocumentText, VisionNotConfiguredError } from "@/lib/ocr/google-vision";
import { pdfFirstPagePng } from "@/lib/ocr/pdf-page-image";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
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
    const text = await visionDocumentText(imageBytes);
    if (!text) {
      return {
        lines: [],
        warnings: [],
        note: "Google Vision อ่านข้อความไม่ได้ — ลองเป็นรูปชัดขึ้นหรือกรอกมือ",
      };
    }
    const parsed = parseProcurementMarkdown(text);
    const note =
      parsed.lines.length > 0
        ? "ดึงรายการด้วย Google Vision"
        : "Vision อ่านข้อความได้แต่จับรายการไม่ครบ — กรอกมือได้";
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
    };
  } catch (error) {
    if (error instanceof VisionNotConfiguredError) return null;
    return {
      lines: [],
      warnings: [],
      note: error instanceof Error ? error.message : "Google Vision ล้มเหลว",
    };
  }
}