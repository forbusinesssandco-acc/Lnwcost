import { ISSUED_DOC_KINDS, type IssuedDocKind } from "@/constants/sheets";
import { DATABASE_SHEET_TITLE } from "@/lib/sheet-title";

export const ISSUED_DOC_KIND_LABEL: Record<string, string> = {
  po: "ใบสั่งซื้อ",
  pqt: "ใบเสนอราคา",
  inv: "ใบกำกับภาษี",
  dn: "ใบส่งสินค้า",
  ivi: "ใบแจ้งหนี้",
  bn: "ใบวางบิล",
  rcpt: "ใบเสร็จรับเงิน",
};

export function issuedDocKindLabel(kind: string): string {
  return ISSUED_DOC_KIND_LABEL[kind] ?? kind;
}

const ISSUED_KIND_USER_SUFFIX = "ผู้ใช้";

/** ชีตชนิดเอกสาร — ไม่ต่อ «ผู้ใช้» (ข้อมูลในชีตเป็นของผู้ใช้อยู่แล้ว) */
export function issuedKindSpreadsheetTitle(kind: string): string {
  return issuedDocKindLabel(kind);
}

/** โฟลเดอร์ Drive เอกสารออกเอง — คำว่า «ผู้ใช้» แยกจากโฟลเดอร์ฝั่งซัพพลายเออร์ */
export function issuedKindDriveFolderTitle(kind: string): string {
  return `${issuedDocKindLabel(kind)}${ISSUED_KIND_USER_SUFFIX}`;
}

/** โหมดอัตโนมัติ — ปลายทางไฟล์ PDF และชีต (สองบรรทัด) */
export function issuedDocAutoSaveTargetLines(kind: string): readonly [pdfLine: string, sheetLine: string] {
  const sheet = issuedKindSpreadsheetTitle(kind);
  return [
    `ไฟล์ PDF บันทึกในโฟลเดอร์ ${issuedKindDriveFolderTitle(kind)}`,
    `ข้อมูลบันทึกในชีต ${sheet}และ${DATABASE_SHEET_TITLE}`,
  ];
}

function legacyIssuedKindSpreadsheetTitle(kind: string): string {
  return `${issuedDocKindLabel(kind)}${ISSUED_KIND_USER_SUFFIX}`;
}

/** ชื่อชีตปัจจุบันและชื่อเก่าที่ต่อ «ผู้ใช้» — ค้นหาสเปรดชีตบน Drive */
export function issuedKindWorkbookTitleCandidates(kind: string): string[] {
  const current = issuedKindSpreadsheetTitle(kind);
  const legacy = legacyIssuedKindSpreadsheetTitle(kind);
  return current === legacy ? [current] : [current, legacy];
}

/** ชื่อชีตชนิดเอกสาร → doc_kind (รองรับชื่อเก่า …ผู้ใช้) */
export function issuedKindFromFolderWorkbookTitle(title: string): IssuedDocKind | undefined {
  const trimmed = title.trim();
  if (!trimmed) return undefined;
  return ISSUED_DOC_KINDS.find((kind) =>
    issuedKindWorkbookTitleCandidates(kind).includes(trimmed),
  );
}

/** ใบกำกับภาษี 2 ช่องตามแบบเต็มรูปกรมสรรพากร; เอกสารอื่น 3 ช่อง */
export type IssuedDocSignatureLabels =
  | readonly [string, string]
  | readonly [string, string, string];

/**
 * ป้ายลายเซ็นท้ายใบ
 * - ใบกำกับภาษี: กรมสรรพากร e-book แบบเต็มรูป (taxinvoice.pdf หน้า 10) — ผู้รับสินค้า / ผู้รับเงิน เท่านั้น
 * - ใบส่งสินค้า / ใบสั่งซื้อ: แนวระเบียบจัดซื้อจัดจ้างพัสดุภาครัฐ (ม.ค. พ.ศ. 2560)
 * - เอกสารขายอื่น: ป้ายตามชนิดเอกสาร + ช่องอนุมัติระบุชื่อเอกสาร
 */
export const ISSUED_DOC_SIGNATURE_LABELS: Record<IssuedDocKind, IssuedDocSignatureLabels> = {
  po: ["ผู้สั่งซื้อ", "ผู้ขาย", "ผู้มีอำนาจอนุมัติสั่งซื้อ"],
  pqt: ["ผู้เสนอราคา", "ผู้รับใบเสนอราคา", "ผู้อนุมัติใบเสนอราคา"],
  inv: ["ผู้รับสินค้า", "ผู้รับเงิน"],
  dn: ["ผู้รับของ", "ผู้ส่งของ", "ผู้อนุมัติใบส่งสินค้า"],
  ivi: ["ผู้รับใบแจ้งหนี้", "ผู้ออกใบแจ้งหนี้", "ผู้อนุมัติใบแจ้งหนี้"],
  bn: ["ผู้รับวางบิล", "ผู้วางบิล", "ผู้อนุมัติใบวางบิล"],
  rcpt: ["ผู้จ่ายเงิน", "ผู้รับเงิน", "ผู้อนุมัติใบเสร็จรับเงิน"],
};

export function issuedDocSignatureSlotCount(kind: IssuedDocKind): 2 | 3 {
  return kind === "inv" ? 2 : 3;
}

export function issuedDocKindFromTitle(docTitle?: string): IssuedDocKind | undefined {
  const title = docTitle?.trim() ?? "";
  if (!title) return undefined;
  const match = Object.entries(ISSUED_DOC_KIND_LABEL).find(([, label]) => label === title);
  return match?.[0] as IssuedDocKind | undefined;
}

export function signatureLabelsForKind(kind: IssuedDocKind): IssuedDocSignatureLabels {
  return ISSUED_DOC_SIGNATURE_LABELS[kind];
}

export function signatureLabelsForDocTitle(docTitle?: string): IssuedDocSignatureLabels | undefined {
  const kind = issuedDocKindFromTitle(docTitle);
  return kind ? ISSUED_DOC_SIGNATURE_LABELS[kind] : undefined;
}

/** ป้ายช่องลายเซ็นที่ 3 (ไม่ใช้กับใบกำกับภาษี) */
export function approverSignatureLabel(docTitle?: string): string {
  const labels = signatureLabelsForDocTitle(docTitle);
  if (!labels || labels.length < 3) return "ผู้มีอำนาจลงนาม";
  return labels[2] ?? "ผู้มีอำนาจลงนาม";
}