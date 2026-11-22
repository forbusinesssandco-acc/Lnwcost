import { bufferToBase64 } from "@/lib/hash";
import type { DraftDocument } from "@/types/procurement";

export async function fillDraftFromAnydoc(
  draft: DraftDocument,
  bytes: ArrayBuffer,
  fileName: string,
  online: boolean,
): Promise<void> {
  if (!online) {
    draft.note = "ออฟไลน์อยู่ — จะแปลงเอกสารด้วย anydoc เมื่อเชื่อมต่อ (ไม่ใช้ AI OCR)";
    return;
  }
  const response = await fetch("/api/convert/document", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileName, dataBase64: bufferToBase64(bytes) }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    lines?: DraftDocument["lines"];
    warnings?: string[];
    note?: string;
    supplierName?: string;
    docNumber?: string;
    docDate?: string;
    statedTotal?: string;
    docType?: DraftDocument["docType"];
  };
  if (!response.ok) {
    draft.note = data.error ?? "แปลงเอกสารไม่สำเร็จ";
    return;
  }
  draft.lines = data.lines ?? [];
  draft.note = data.note ?? (data.warnings ?? []).join(" ");
  if (data.supplierName) draft.supplierName = data.supplierName;
  if (data.docNumber) draft.docNumber = data.docNumber;
  if (data.docDate) draft.docDate = data.docDate;
  if (data.statedTotal) draft.statedTotal = data.statedTotal;
  if (data.docType) draft.docType = data.docType;
}