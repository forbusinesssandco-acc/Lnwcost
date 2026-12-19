import {
  ISSUED_DOC_KINDS,
  SALES_DOC_HEADERS,
  SALES_DOC_LINE_HEADERS,
  type IssuedDocKind,
} from "@/constants/sheets";

export type { IssuedDocKind };

/** หัวใบตาม doc_kind — คู่กับ {kind}_document_lines */
const DOC_TAB: Record<IssuedDocKind, string> = {
  po: "po_documents",
  pqt: "pqt_documents",
  inv: "inv_documents",
  dn: "dn_documents",
  ivi: "ivi_documents",
  bn: "bn_documents",
  rcpt: "rcpt_documents",
};

const LINE_TAB: Record<IssuedDocKind, string> = {
  po: "po_document_lines",
  pqt: "pqt_document_lines",
  inv: "inv_document_lines",
  dn: "dn_document_lines",
  ivi: "ivi_document_lines",
  bn: "bn_document_lines",
  rcpt: "rcpt_document_lines",
};

/** ชื่อแท็บที่เลิกใช้แล้ว (ไทย / sales_documents / issued_*) */
export const RETIRED_THAI_ISSUED_DOC_TAB: Record<IssuedDocKind, string> = {
  po: "ใบสั่งซื้อ",
  pqt: "ใบเสนอราคา",
  inv: "ใบกำกับภาษี",
  dn: "ใบส่งสินค้า",
  ivi: "ใบแจ้งหนี้",
  bn: "ใบวางบิล",
  rcpt: "ใบเสร็จรับเงิน",
};

export const RETIRED_THAI_ISSUED_LINE_TAB: Record<IssuedDocKind, string> = {
  po: "รายการใบสั่งซื้อ",
  pqt: "รายการใบเสนอราคา",
  inv: "รายการใบกำกับภาษี",
  dn: "รายการใบส่งสินค้า",
  ivi: "รายการใบแจ้งหนี้",
  bn: "รายการใบวางบิล",
  rcpt: "รายการใบเสร็จรับเงิน",
};

export const RETIRED_ISSUED_ENGLISH_DOC_TAB: Record<IssuedDocKind, string> = {
  po: "issued_po",
  pqt: "issued_pqt",
  inv: "issued_inv",
  dn: "issued_dn",
  ivi: "issued_ivi",
  bn: "issued_bn",
  rcpt: "issued_rcpt",
};

export const RETIRED_ISSUED_ENGLISH_LINE_TAB: Record<IssuedDocKind, string> = {
  po: "issued_po_lines",
  pqt: "issued_pqt_lines",
  inv: "issued_inv_lines",
  dn: "issued_dn_lines",
  ivi: "issued_ivi_lines",
  bn: "issued_bn_lines",
  rcpt: "issued_rcpt_lines",
};

export function issuedDocTabTitle(kind: string): string | null {
  if (!ISSUED_DOC_KINDS.includes(kind as IssuedDocKind)) return null;
  return DOC_TAB[kind as IssuedDocKind];
}

export function issuedDocLineTabTitle(kind: string): string | null {
  if (!ISSUED_DOC_KINDS.includes(kind as IssuedDocKind)) return null;
  return LINE_TAB[kind as IssuedDocKind];
}

export function issuedDocRequiredTabEntries(): { title: string; headers: readonly string[] }[] {
  return ISSUED_DOC_KINDS.flatMap((kind) => [
    { title: DOC_TAB[kind], headers: SALES_DOC_HEADERS },
    { title: LINE_TAB[kind], headers: SALES_DOC_LINE_HEADERS },
  ]);
}

type IssuedKindSheetSnapshot = { title: string; headers: string[] };

/** แท็บหัวใบ+รายการของชนิดนั้นมีคอลัมน์ครบตามแอป */
export function gridsMatchIssuedKindSchema(
  found: IssuedKindSheetSnapshot[],
  kind: IssuedDocKind,
): boolean {
  const docTitle = DOC_TAB[kind];
  const lineTitle = LINE_TAB[kind];
  const byTitle = new Map(found.map((sheet) => [sheet.title, new Set(sheet.headers)]));
  const docHeaders = byTitle.get(docTitle);
  const lineHeaders = byTitle.get(lineTitle);
  if (!docHeaders || !lineHeaders) return false;
  return (
    SALES_DOC_HEADERS.every((header) => docHeaders.has(header)) &&
    SALES_DOC_LINE_HEADERS.every((header) => lineHeaders.has(header))
  );
}

export function allIssuedDocumentTabTitles(): string[] {
  return ISSUED_DOC_KINDS.map((kind) => DOC_TAB[kind]);
}

export function allIssuedLineTabTitles(): string[] {
  return ISSUED_DOC_KINDS.map((kind) => LINE_TAB[kind]);
}

export function allIssuedSyncTabTitles(): string[] {
  return [...allIssuedDocumentTabTitles(), ...allIssuedLineTabTitles()];
}

export function allRetiredBlankDocTabTitles(): string[] {
  return ISSUED_DOC_KINDS.flatMap((kind) => [
    RETIRED_THAI_ISSUED_DOC_TAB[kind],
    RETIRED_THAI_ISSUED_LINE_TAB[kind],
    RETIRED_ISSUED_ENGLISH_DOC_TAB[kind],
    RETIRED_ISSUED_ENGLISH_LINE_TAB[kind],
  ]);
}
