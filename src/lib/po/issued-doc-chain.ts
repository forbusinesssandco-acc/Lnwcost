import { ISSUED_DOC_KINDS, type IssuedDocKind } from "@/constants/sheets";
import type { SalesDocEditorMode } from "@/lib/po/sales-doc-mode";

export type IssuedDocConvertTarget = {
  targetKind: IssuedDocKind;
  mode: SalesDocEditorMode;
};

const KIND_MODE: Record<IssuedDocKind, SalesDocEditorMode> = {
  po: "po",
  pqt: "quote",
  inv: "tax-invoice",
  dn: "delivery-note",
  ivi: "invoice",
  bn: "billing",
  rcpt: "receipt",
};

/** แปลงเป็นชนิดอื่นได้ทุกแบบ ยกเว้นชนิดเดียวกับต้นทาง */
export function issuedDocConvertTargets(fromKind: string): IssuedDocConvertTarget[] {
  const from = fromKind.trim();
  if (!ISSUED_DOC_KINDS.includes(from as IssuedDocKind)) return [];
  return ISSUED_DOC_KINDS.filter((kind) => kind !== from).map((targetKind) => ({
    targetKind,
    mode: KIND_MODE[targetKind],
  }));
}
