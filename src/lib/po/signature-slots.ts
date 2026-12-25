import type { IssuedDocKind } from "@/constants/sheets";
import { imageBlobBytes } from "@/lib/companies/blob-data-url";
import type { CompanyRecord } from "@/lib/companies/store";
import { resolveIssuerNameForDocument } from "@/lib/po/doc-number-rules";
import {
  approverSignatureLabel,
  issuedDocKindFromTitle,
  signatureLabelsForDocTitle,
} from "@/lib/po/issued-doc-labels";
import type { PoDocumentInput, PoSignatureSlot } from "@/lib/po/types";

export type SignatureSlotEditorDraft = {
  label: string;
  name: string;
  signature?: Blob;
  signedDate: string;
};

const TAX_INVOICE_TITLE = "ใบกำกับภาษี";

/** ช่องลายเซ็นฝั่งซัพพลายเออร์/ลูกค้า — ห้ามอัปโหลดจากแอป */
export function isCounterpartySignatureSlot(
  kind: IssuedDocKind,
  slotIndex: number,
  slotCount: number,
): boolean {
  if (slotCount <= 0) return true;
  if (slotCount === 2) return slotIndex === 0;
  // ใบสั่งซื้อ / PQT: ช่องกลางเป็นฝั่งคู่ค้า; เอกสารขายอื่น: ช่องแรก
  if (kind === "po" || kind === "pqt") return slotIndex === 1;
  return slotIndex === 0;
}

export function isUserEditableSignatureSlot(
  kind: IssuedDocKind,
  slotIndex: number,
  slotCount: number,
): boolean {
  return !isCounterpartySignatureSlot(kind, slotIndex, slotCount);
}

/** คงค่าที่ผู้ใช้แก้ใน editor เมื่อโหลดบริษัทซ้ำ (เช่น สลับแท็บแล้วกลับ) */
export function reconcileSignatureSlotDrafts(
  fresh: SignatureSlotEditorDraft[],
  current: readonly SignatureSlotEditorDraft[] | null,
  companySignatureIndex: number,
): SignatureSlotEditorDraft[] {
  if (!current || current.length !== fresh.length) return fresh;
  return fresh.map((slot, index) => {
    const prev = current[index];
    if (!prev) return slot;
    return {
      ...slot,
      label: prev.label.trim() ? prev.label : slot.label,
      name: index === companySignatureIndex ? slot.name : prev.name.trim() ? prev.name : slot.name,
      signature: prev.signature ?? slot.signature,
      signedDate: prev.signedDate.trim() ? prev.signedDate : slot.signedDate,
    };
  });
}

export function defaultSignatureSlotDrafts(
  signatureLabels: readonly string[],
  companySignatureIndex: 0 | 1 | 2,
  company: CompanyRecord,
  issuedDocKind: IssuedDocKind,
  launchBuyerName?: string,
  savedSignatureDates?: [string, string, string],
  /** ใส่ทุกช่องเมื่อออกใบใหม่จากระบบ (ไม่มีค่าจากชีต) */
  defaultDocDate?: string,
): SignatureSlotEditorDraft[] {
  const issuerName = resolveIssuerNameForDocument(company, issuedDocKind, launchBuyerName);
  const autoDate = defaultDocDate?.trim() ?? "";
  const slotCount = signatureLabels.length;
  return signatureLabels.map((label, index) => ({
    label,
    name: index === companySignatureIndex ? issuerName : "",
    signature: index === companySignatureIndex ? (company.signature ?? undefined) : undefined,
    signedDate: isCounterpartySignatureSlot(issuedDocKind, index, slotCount)
      ? ""
      : savedSignatureDates !== undefined
        ? (savedSignatureDates[index]?.trim() ?? "")
        : index === companySignatureIndex
          ? autoDate
          : "",
  }));
}

export function resolveSignatureSlots(
  input: Pick<
    PoDocumentInput,
    | "signatureSlots"
    | "partyLayout"
    | "docTitle"
    | "signatureLabels"
    | "companySignatureIndex"
    | "signaturePng"
    | "company"
  >,
): PoSignatureSlot[] {
  if (input.signatureSlots) {
    if (input.docTitle?.trim() === TAX_INVOICE_TITLE) {
      return input.signatureSlots.slice(0, 2);
    }
    return input.signatureSlots;
  }

  const byTitle = signatureLabelsForDocTitle(input.docTitle);
  const approver = approverSignatureLabel(input.docTitle);
  const salesParty = input.partyLayout === "sales";
  const salesQuote = input.docTitle?.trim() === "ใบเสนอราคา";
  const labels =
    input.signatureLabels ??
    byTitle ??
    (salesQuote
      ? (["ผู้เสนอราคา", "ผู้รับใบเสนอราคา", approver] as const)
      : salesParty
        ? (["ผู้รับสินค้า", "ผู้รับเงิน", approver] as const)
        : (["ผู้สั่งซื้อ", "ผู้ขาย", approver] as const));
  const companySignIndex = input.companySignatureIndex ?? 0;
  const taxInvoice = issuedDocKindFromTitle(input.docTitle) === "inv";
  const slotLabels = taxInvoice ? labels.slice(0, 2) : labels;
  return slotLabels.map((label, index) => ({
    label,
    name: index === companySignIndex ? input.company.buyerName.trim() : "",
    signaturePng: index === companySignIndex ? input.signaturePng ?? null : null,
    signedDate: "",
  }));
}

export async function signatureSlotsFromDrafts(
  drafts: SignatureSlotEditorDraft[],
): Promise<PoSignatureSlot[]> {
  return Promise.all(
    drafts.map(async (draft) => ({
      label: draft.label.trim(),
      name: draft.name.trim(),
      signaturePng: await imageBlobBytes(draft.signature),
      signedDate: draft.signedDate.trim() || undefined,
    })),
  );
}

/** บันทึกชีต — คอลัมน์วันที่ยัง 3 ช่อง; ใบกำกับภาษีใช้แค่ 1–2 */
export function signatureDatesForSheet(
  slots: readonly SignatureSlotEditorDraft[],
  kind: IssuedDocKind,
): [string, string, string] {
  const slotCount = slots.length;
  const pick = (index: number) => {
    if (index >= slotCount || isCounterpartySignatureSlot(kind, index, slotCount)) return "";
    return slots[index]?.signedDate.trim() ?? "";
  };
  return [pick(0), pick(1), pick(2)];
}