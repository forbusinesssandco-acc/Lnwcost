/**
 * Copy helpers for modals, banners, and notices — see `.cursor/rules/notice-overlay-copy.mdc`.
 */
import { isUnknownSupplierName, SUPPLIER_LABEL } from "@/constants/supplier-display";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";

const DEFAULT_SUCCESS_TITLE = "สำเร็จ";

/** Captured seller documents (`CONTEXT.md`) — not issued PQT/PO. */
export const CAPTURED_DOC_TYPE_LABEL = {
  quote: "ใบเสนอราคา",
  bill: "บิล",
} as const;

export type CapturedDocType = keyof typeof CAPTURED_DOC_TYPE_LABEL;

export function capturedDocTypeLabel(docType: CapturedDocType): string {
  return CAPTURED_DOC_TYPE_LABEL[docType];
}

export type CapturedDocRef = {
  docType: CapturedDocType;
  docNumber?: string;
  fileName?: string;
  supplierName?: string;
};

/** ชนิด + เลขที่/ชื่อไฟล์/ซัพพลายเออร์ — สำหรับหัวข้อ modal */
export function capturedDocIdentify(ref: CapturedDocRef): string {
  const kind = capturedDocTypeLabel(ref.docType);
  const number = ref.docNumber?.trim();
  if (number) return `${kind} ${number}`;
  const file = ref.fileName?.trim();
  if (file) return `${kind} ${file}`;
  const seller = ref.supplierName?.trim();
  if (seller && !isUnknownSupplierName(seller)) return `${kind} · ${seller}`;
  return kind;
}

export function saveCapturedDocsConfirmTitle(refs: CapturedDocRef[]): string {
  if (refs.length === 0) return "บันทึกลงชีต?";
  if (refs.length === 1) return `บันทึก${capturedDocIdentify(refs[0]!)}?`;
  const kinds = new Set(refs.map((r) => capturedDocTypeLabel(r.docType)));
  const kindLabel = kinds.size === 1 ? [...kinds][0]! : "ใบเสนอราคาและบิล";
  return `บันทึก${kindLabel} ${refs.length} ใบ?`;
}

export function saveCapturedDocsConfirmDetail(refs: CapturedDocRef[], lineCounts?: number[]): string[] {
  if (refs.length === 0) return ["บันทึกหัวใบ ซัพพลายเออร์ และรายการลงชีต"];
  if (refs.length === 1) {
    const r = refs[0]!;
    const lines = lineCounts?.[0];
    const seller = r.supplierName?.trim();
    const sellerBit =
      seller && !isUnknownSupplierName(seller) ? `${SUPPLIER_LABEL} ${seller}` : SUPPLIER_LABEL;
    const lineBit = lines != null && lines > 0 ? ` · ${lines} รายการ` : "";
    return [`บันทึก${sellerBit}${lineBit}ลงชีต`];
  }
  const lines = refs.slice(0, 5).map((r) => `· ${capturedDocIdentify(r)}`);
  if (refs.length > 5) lines.push(`· และอีก ${refs.length - 5} ใบ`);
  return lines;
}

/** Issued PO / PQT / … — re-export for notice call sites. */
export { issuedDocKindLabel };

export function successModalCopy(message: string): { title: string; description?: string } {
  const trimmed = message.trim();
  if (!trimmed) return { title: DEFAULT_SUCCESS_TITLE };
  if (trimmed.length > 44 || /[·\n]/.test(trimmed)) {
    return { title: DEFAULT_SUCCESS_TITLE, description: trimmed };
  }
  return { title: trimmed };
}

const DEFAULT_FAILURE_TITLE = "ดำเนินการไม่สำเร็จ";

/** บริษัทบันทึกใน IndexedDB แล้ว แต่ push แท็บ companies ไม่ผ่าน */
export const COMPANY_SAVED_SHEET_PUSH_FAILED =
  "บันทึกในเครื่องแล้ว ส่งชีตไม่สำเร็จ ลองอีกครั้ง";

export function isCompanySavedSheetPushFailed(message: string): boolean {
  return message.trim() === COMPANY_SAVED_SHEET_PUSH_FAILED;
}

export function failureModalCopy(
  message: string,
  kind: "error" | "warn",
): { title: string; description?: string } {
  const trimmed = message.trim();
  if (!trimmed) return { title: kind === "warn" ? "ต้องตรวจสอบ" : DEFAULT_FAILURE_TITLE };
  if (isCompanySavedSheetPushFailed(trimmed)) {
    return { title: "ส่งชีตไม่สำเร็จ", description: trimmed };
  }
  if (/^บันทึกชีตไม่สำเร็จ:/.test(trimmed) || /^เก็บใน Drive แล้ว\s*·\s*ชีต:/.test(trimmed)) {
    return { title: "บันทึกชีตไม่สำเร็จ", description: trimmed };
  }
  if (kind === "warn") {
    return trimmed.length > 44 || /[·\n]/.test(trimmed)
      ? { title: "ต้องตรวจสอบ", description: trimmed }
      : { title: trimmed };
  }
  return trimmed.length > 44 || /[·\n]/.test(trimmed)
    ? { title: DEFAULT_FAILURE_TITLE, description: trimmed }
    : { title: trimmed };
}