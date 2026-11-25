import type { DocumentConvertResult } from "@/lib/anydoc/convert";
import { assignDocumentFacts } from "@/lib/draft";
import type { DraftDocument } from "@/types/procurement";

/** เติมชื่อและข้อมูลผู้ขายจากการแปลงล่าสุด โดยไม่ลบรายการสินค้าเดิม */
export function mergeVendorFields(draft: DraftDocument, converted: DocumentConvertResult): DraftDocument {
  const next: DraftDocument = { ...draft, lines: draft.lines, payments: draft.payments };
  if (converted.supplierName?.trim()) next.supplierName = converted.supplierName.trim();
  if (converted.docNumber?.trim() && !next.docNumber.trim()) next.docNumber = converted.docNumber.trim();
  assignDocumentFacts(next, converted as Partial<DraftDocument>);
  if (converted.payments?.length) next.payments = converted.payments;
  return next;
}