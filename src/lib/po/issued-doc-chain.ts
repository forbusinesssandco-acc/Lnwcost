import type { IssuedDocKind } from "@/constants/sheets";
import type { SalesDocEditorMode } from "@/lib/po/sales-doc-mode";

export type IssuedDocConvertTarget = {
  targetKind: IssuedDocKind;
  mode: SalesDocEditorMode;
};

/** ขั้นถัดไปที่รองรับแปลงในคลิกเดียว (เปิดตัวแก้ไขพร้อมข้อมูลจากชีต) */
const ISSUED_DOC_CONVERT_CHAIN: Partial<Record<IssuedDocKind, IssuedDocConvertTarget[]>> = {
  pqt: [
    { targetKind: "bn", mode: "billing" },
    { targetKind: "inv", mode: "tax-invoice" },
  ],
  inv: [{ targetKind: "rcpt", mode: "receipt" }],
  bn: [{ targetKind: "rcpt", mode: "receipt" }],
};

export function issuedDocConvertTargets(fromKind: string): IssuedDocConvertTarget[] {
  if (!fromKind.trim()) return [];
  return ISSUED_DOC_CONVERT_CHAIN[fromKind as IssuedDocKind] ?? [];
}