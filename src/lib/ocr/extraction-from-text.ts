import { parseProcurementMarkdown } from "@/lib/parse/procurement-markdown";
import { presentDocumentFields } from "@/lib/parse/document-facts";
import type { Extraction } from "@/lib/ai/provider";
import { extractionSchema } from "@/lib/ai/provider";
import { chooseProcurementParse, type ProcurementParse } from "@/lib/ocr/choose-parse";

export function extractionFromParsed(parsed: ProcurementParse): Extraction | null {
  if (parsed.lines.length === 0) return null;
  return extractionSchema.parse({
    supplierName: parsed.meta.supplierName,
    docType: parsed.meta.docType,
    docNumber: parsed.meta.docNumber,
    docDate: parsed.meta.docDate,
    vatMode: parsed.meta.vatMode,
    billDiscount: "0",
    statedTotal: parsed.meta.statedTotal,
    ...presentDocumentFields(parsed.meta, parsed.payments),
    lines: parsed.lines.map((line) => ({
      name: line.name,
      quantity: line.quantity,
      unit: line.unit,
      amount: line.amount,
      freeQuantity: line.freeQuantity,
      sku: line.sku ?? "",
      spec: line.spec ?? "",
      unitPrice: line.unitPrice ?? "",
      lineDiscount: line.lineDiscount ?? "",
      vatRate: line.vatRate ?? "",
    })),
  });
}

export function extractionFromMarkdownText(text: string): Extraction | null {
  return extractionFromParsed(parseProcurementMarkdown(text));
}

export function extractionFromVisionRead(text: string, layoutMarkdown: string): Extraction | null {
  return extractionFromParsed(chooseProcurementParse(text, layoutMarkdown));
}