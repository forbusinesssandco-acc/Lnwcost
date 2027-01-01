import { bufferToBase64 } from "@/lib/hash";
import { assignDocumentFacts, emptyDraft } from "@/lib/draft";
import type { DraftDocument } from "@/types/procurement";

export async function fillDraftFromAnydoc(
  draft: DraftDocument,
  bytes: ArrayBuffer,
  fileName: string,
  online: boolean,
  allowOcr = false,
): Promise<DraftDocument[]> {
  if (!online) {
    draft.note = "ออฟไลน์อยู่ — จะแปลงเอกสารด้วย anydoc เมื่อเชื่อมต่อ (ไม่ใช้ AI OCR)";
    return [draft];
  }
  const response = await fetch("/api/convert/document", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileName, dataBase64: bufferToBase64(bytes), consent: { ocr: allowOcr } }),
  });
  const data = (await response.json().catch(() => ({}))) as Partial<DraftDocument> & {
    error?: string;
    warnings?: string[];
    note?: string;
    documents?: Array<Partial<DraftDocument> & { note?: string; warnings?: string[] }>;
  };
  if (!response.ok) {
    draft.note = data.error ?? "แปลงเอกสารไม่สำเร็จ";
    return [draft];
  }
  const parts = data.documents && data.documents.length > 1 ? data.documents : [data];
  return parts.map((part, index) => {
    const next = index === 0 ? draft : emptyDraft(draft.contentHash, draft.source);
    applyConvertedPart(next, part);
    return next;
  });
}

function applyConvertedPart(
  draft: DraftDocument,
  data: Partial<DraftDocument> & { note?: string; warnings?: string[] },
): void {
  draft.lines = data.lines ?? [];
  draft.note = data.note ?? (data.warnings ?? []).join(" ");
  if (data.supplierName) draft.supplierName = data.supplierName;
  if (data.docNumber) draft.docNumber = data.docNumber;
  if (data.docDate) draft.docDate = data.docDate;
  if (data.statedTotal) draft.statedTotal = data.statedTotal;
  if (data.docType) draft.docType = data.docType;
  if (data.vatMode) draft.vatMode = data.vatMode;
  if (data.billDiscount) draft.billDiscount = data.billDiscount;
  assignDocumentFacts(draft, data);
}