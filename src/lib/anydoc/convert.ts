import { toMarkdownBytes } from "@firecrawl/anydoc";
import { anydocFormatFromFileName } from "@/lib/anydoc/formats";
import { convertWithGoogleVision } from "@/lib/ocr/vision-document";
import { convertWithPaddlePdf } from "@/lib/ocr/paddle-document";
import { needsVisionRead, readScore } from "@/lib/ocr/extraction-quality";
import { extractLabeledVendorName, presentDocumentFields, repairThaiQuoteOcr } from "@/lib/parse/document-facts";
import { parseProcurementDocuments, parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import { preferProcurementParse } from "@/lib/ocr/choose-parse";
import { pdfLayoutPlainText } from "@/lib/pdf/layout-text";
import type { DraftLine, DraftPayment, VatMode } from "@/types/procurement";

type ConvertErr = Error & { code?: string; pages?: number[] };

function userMessage(error: ConvertErr): string {
  switch (error.code) {
    case "needsOcr":
      return "PDF สแกน อัปโหลดเป็นรูปเปิด OCR หรือกรอกเอง";
    case "encrypted":
      return "ไฟล์ล็อกรหัส ปลดแล้วอัปโหลดใหม่";
    case "unsupported":
      return "ยังไม่รองรับรูปแบบนี้";
    case "malformed":
    case "missingPart":
      return "อ่านเอกสารไม่ได้ ลองไฟล์อื่นหรือกรอกเอง";
    case "resourceLimit":
      return "ไฟล์ใหญ่เกินสำหรับแปลงบนเซิร์ฟเวอร์";
    default:
      return "แปลงไม่สำเร็จ กรอกรายการเองได้";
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
  vatMode?: VatMode;
  billDiscount?: string;
  payments?: DraftPayment[];
  sellerAddress?: string;
  sellerBranch?: string;
  sellerBranchCode?: string;
  sellerBranchExtra?: string;
  sellerListedOffices?: { branch: string; branchCode: string; address: string }[];
  sellerTaxId?: string;
  sellerPhone?: string;
  sellerMobile?: string;
  sellerEmail?: string;
  sellerWebsite?: string;
  salesperson?: string;
  customerName?: string;
  customerBranch?: string;
  customerBranchCode?: string;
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
  documents?: DocumentConvertResult[];
};

async function withPdfLayoutVendor(
  bytes: Uint8Array,
  result: DocumentConvertResult,
): Promise<DocumentConvertResult> {
  try {
    const layerText = await pdfLayoutPlainText(bytes);
    if (!extractLabeledVendorName(repairThaiQuoteOcr(layerText))) return result;
    const layer = parseProcurementMarkdown(layerText);
    if (!layer.meta.supplierName.trim()) return result;
    return {
      ...result,
      supplierName: layer.meta.supplierName,
      sellerTaxId: layer.meta.sellerTaxId || result.sellerTaxId,
      customerTaxId: layer.meta.customerTaxId || result.customerTaxId,
    };
  } catch {
    return result;
  }
}

function layoutLayerNote(parsed: ReturnType<typeof parseProcurementDocuments>[number]): string {
  if (parsed.lines.length > 0) return "ดึงรายการด้วยเลเยอร์ PDF";
  if (parsed.meta.supplierName.trim()) return "ดึงหัวใบจากเลเยอร์ PDF";
  return "แปลงแล้วแต่ไม่พบตารางราคา กรอกเองได้";
}

async function convertFromPdfTextLayer(bytes: Uint8Array): Promise<DocumentConvertResult | null> {
  try {
    const layerText = await pdfLayoutPlainText(bytes);
    if (!layerText.trim()) return null;
    const documents = parseProcurementDocuments(layerText).map((parsed) => {
      const result = toConvertResult(parsed);
      result.note = layoutLayerNote(parsed);
      return result;
    });
    const base = documents[0];
    if (!base) return null;
    if (documents.length > 1) return { ...base, documents };
    return base;
  } catch {
    return null;
  }
}

function layoutReadTrusted(doc: DocumentConvertResult): boolean {
  return !needsVisionRead({
    lines: doc.lines,
    statedTotal: doc.statedTotal,
    supplierName: doc.supplierName,
    docNumber: doc.docNumber,
  });
}

function preferConvertRead(
  primary: DocumentConvertResult,
  alternate: DocumentConvertResult | null | undefined,
): DocumentConvertResult {
  if (!alternate) return primary;
  if (readScore(alternate) > readScore(primary)) return alternate;
  if (alternate.lines.length > primary.lines.length) return alternate;
  return primary;
}

async function tryPaddlePdfScan(bytes: Uint8Array): Promise<DocumentConvertResult | null> {
  return convertWithPaddlePdf(bytes);
}

function toConvertResult(parsed: ReturnType<typeof parseProcurementDocuments>[number]): DocumentConvertResult {
  const note = [
    parsed.lines.length > 0
      ? "ดึงรายการด้วย anydoc"
      : [parsed.warnings.join(" "), parsed.meta.supplierName ? "" : "ไม่พบชื่อซัพพลายเออร์"].filter(Boolean).join(" ") ||
        "แปลงแล้วแต่ไม่พบตารางราคา กรอกเองได้",
    parsed.meta.termsNote,
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 1000);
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

export async function convertDocumentBytes(
  bytes: Uint8Array,
  fileName: string,
  allowVision = false,
): Promise<DocumentConvertResult> {
  const format = anydocFormatFromFileName(fileName);

  try {
    const markdown = await toMarkdownBytes(bytes, format);
    let parsedList = parseProcurementDocuments(markdown);
    if (format === "pdf") {
      try {
        const layerText = await pdfLayoutPlainText(bytes);
        if (layerText.trim()) {
          const layerDocs = parseProcurementDocuments(layerText);
          parsedList = parsedList.map((doc, index) => {
            const layerDoc = layerDocs[index] ?? parseProcurementMarkdown(layerText);
            const merged = preferProcurementParse(doc, layerDoc);
            // shortcut: ป้ายซัพพลายเออร์อ่านจากข้อความทั้งไฟล์, แยกต่อใบเมื่อ PDF รวมหลายใบที่มีป้ายคนละชื่อ
            if (!extractLabeledVendorName(repairThaiQuoteOcr(layerText)) || !layerDoc.meta.supplierName) {
              return merged;
            }
            return {
              ...merged,
              meta: {
                ...merged.meta,
                supplierName: layerDoc.meta.supplierName,
                sellerTaxId: layerDoc.meta.sellerTaxId || merged.meta.sellerTaxId,
                customerTaxId: layerDoc.meta.customerTaxId || merged.meta.customerTaxId,
              },
            };
          });
        }
      } catch {
        // pdfjs layout read is optional when anydoc already succeeded
      }
    }
    const documents = parsedList.map((parsed) => toConvertResult(parsed));
    const base = documents[0]!;
    const nothingRead = documents.every((doc) => doc.lines.length === 0);
    const singleUnclear = documents.length === 1 && needsVisionRead(base);
    if (format === "pdf" && (nothingRead || singleUnclear)) {
      let best = base;
      const paddle = await tryPaddlePdfScan(bytes);
      if (paddle?.lines.length) best = preferConvertRead(best, paddle);
      if (
        allowVision &&
        (documents.length > 1 || needsVisionRead(best))
      ) {
        const vision = await convertWithGoogleVision(bytes, fileName);
        if (vision?.lines.length) best = preferConvertRead(best, vision);
      }
      if (best !== base || (paddle && paddle.lines.length > 0)) {
        return withPdfLayoutVendor(bytes, best);
      }
    }
    if (documents.length > 1) {
      return { ...base, documents };
    }
    return format === "pdf" ? withPdfLayoutVendor(bytes, base) : base;
  } catch (error) {
    const err = error as ConvertErr;
    if (format === "pdf" && err.code === "needsOcr") {
      const layout = await convertFromPdfTextLayer(bytes);
      if (layout?.lines.length && layoutReadTrusted(layout)) {
        return withPdfLayoutVendor(bytes, layout);
      }
      let best = layout;
      const paddle = await tryPaddlePdfScan(bytes);
      if (paddle?.lines.length) {
        best = best ? preferConvertRead(best, paddle) : paddle;
        if (layoutReadTrusted(best)) return withPdfLayoutVendor(bytes, best);
      }
      if (allowVision) {
        const vision = await convertWithGoogleVision(bytes, fileName);
        if (vision?.lines.length) {
          best = best ? preferConvertRead(best, vision) : vision;
          return withPdfLayoutVendor(bytes, best);
        }
      }
      if (best?.lines.length) return withPdfLayoutVendor(bytes, best);
      if (allowVision) {
        return {
          lines: [],
          warnings: [],
          note: process.env.GOOGLE_VISION_API_KEY
            ? `${userMessage(err)} (ตั้ง GOOGLE_VISION_API_KEY แล้วแต่อ่านไม่สำเร็จ)`
            : `${userMessage(err)} ตั้ง GOOGLE_VISION_API_KEY ใน .env เพื่ออ่าน PDF สแกน`,
        };
      }
      throw new Error(userMessage(err));
    }
    throw new Error(userMessage(err));
  }
}