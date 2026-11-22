import { toMarkdownBytes } from "@firecrawl/anydoc";
import { anydocFormatFromFileName } from "@/lib/anydoc/formats";
import { convertWithGoogleVision } from "@/lib/ocr/vision-document";
import { presentDocumentFields } from "@/lib/parse/document-facts";
import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import type { DraftLine, DraftPayment } from "@/types/procurement";

type ConvertErr = Error & { code?: string; pages?: number[] };

function userMessage(error: ConvertErr): string {
  switch (error.code) {
    case "needsOcr":
      return "PDF นี้เป็นภาพสแกน — อัปโหลดเป็นรูปแล้วเปิดอ่านรูปด้วย AI หรือกรอกรายการเอง";
    case "encrypted":
      return "ไฟล์มีรหัสผ่าน — ปลดล็อกแล้วอัปโหลดใหม่";
    case "unsupported":
      return "รูปแบบไฟล์นี้ยังไม่รองรับ";
    case "malformed":
    case "missingPart":
      return "อ่านเอกสารไม่ได้ — ลองไฟล์อื่นหรือกรอกรายการเอง";
    case "resourceLimit":
      return "ไฟล์ใหญ่เกินไปสำหรับแปลงในเซิร์ฟเวอร์";
    default:
      return "แปลงเอกสารไม่สำเร็จ — กรอกรายการเองได้";
  }
}

export type DocumentConvertResult = {
  lines: DraftLine[];
  warnings: string[];
  note: string;
  supplierName?: string;
  docNumber?: string;
  docDate?: string;
  statedTotal?: string;
  docType?: "quote" | "bill";
  payments?: DraftPayment[];
  sellerAddress?: string;
  sellerTaxId?: string;
  sellerPhone?: string;
  sellerMobile?: string;
  sellerEmail?: string;
  sellerWebsite?: string;
  salesperson?: string;
  customerName?: string;
  customerAddress?: string;
  customerTaxId?: string;
  customerPhone?: string;
  customerEmail?: string;
  referenceNo?: string;
  validityText?: string;
  dueDate?: string;
  whtAmount?: string;
  paymentAmount?: string;
  preparedBy?: string;
  preparedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  receivedBy?: string;
  receivedAt?: string;
};

export async function convertDocumentBytes(bytes: Uint8Array, fileName: string): Promise<DocumentConvertResult> {
  const format = anydocFormatFromFileName(fileName);

  try {
    const markdown = await toMarkdownBytes(bytes, format);
    const parsed = parseProcurementMarkdown(markdown);
    const note =
      parsed.lines.length > 0
        ? "ดึงรายการจากเอกสารด้วย anydoc"
        : [parsed.warnings.join(" "), parsed.meta.supplierName ? "" : "ไม่พบชื่อผู้ขายอัตโนมัติ"].filter(Boolean).join(" ") ||
          "แปลงเอกสารแล้วแต่ไม่พบตารางราคา — กรอกรายการเองได้";
    const base = {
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
    if (parsed.lines.length === 0 && format === "pdf") {
      const vision = await convertWithGoogleVision(bytes, fileName);
      if (vision?.lines.length) return vision;
    }
    return base;
  } catch (error) {
    const err = error as ConvertErr;
    if (err.code === "needsOcr") {
      const vision = await convertWithGoogleVision(bytes, fileName);
      if (vision) return vision;
      return {
        lines: [],
        warnings: [],
        note: process.env.GOOGLE_VISION_API_KEY
          ? `${userMessage(err)} (ตั้ง GOOGLE_VISION_API_KEY แล้วแต่อ่านไม่สำเร็จ)`
          : `${userMessage(err)} — ตั้ง GOOGLE_VISION_API_KEY ใน .env เพื่ออ่าน PDF สแกน`,
      };
    }
    throw new Error(userMessage(err));
  }
}