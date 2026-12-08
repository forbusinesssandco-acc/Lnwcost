import type { IssuedDocKind } from "@/constants/sheets";
import type { CompanyRecord } from "@/lib/companies/store";
import { resolveIssuerNameForDocument } from "@/lib/po/doc-number-rules";
import type { PoDocumentInput, PoSignatureSlot } from "@/lib/po/types";

export type SignatureSlotEditorDraft = {
  label: string;
  name: string;
  signature?: Blob;
};

export function defaultSignatureSlotDrafts(
  signatureLabels: [string, string, string],
  companySignatureIndex: 0 | 1 | 2,
  company: CompanyRecord,
  issuedDocKind: IssuedDocKind,
  launchBuyerName?: string,
): [SignatureSlotEditorDraft, SignatureSlotEditorDraft, SignatureSlotEditorDraft] {
  const issuerName = resolveIssuerNameForDocument(company, issuedDocKind, launchBuyerName);
  return signatureLabels.map((label, index) => ({
    label,
    name: index === companySignatureIndex ? issuerName : "",
    signature: index === companySignatureIndex ? company.signature : undefined,
  })) as [SignatureSlotEditorDraft, SignatureSlotEditorDraft, SignatureSlotEditorDraft];
}

export function resolveSignatureSlots(
  input: Pick<
    PoDocumentInput,
    "signatureSlots" | "partyLayout" | "signatureLabels" | "companySignatureIndex" | "signaturePng" | "company"
  >,
): [PoSignatureSlot, PoSignatureSlot, PoSignatureSlot] {
  if (input.signatureSlots) return input.signatureSlots;

  const salesQuote = input.partyLayout === "sales";
  const labels =
    input.signatureLabels ??
    (salesQuote
      ? (["ผู้เสนอราคา", "ผู้รับใบเสนอราคา", "ผู้อนุมัติ"] as const)
      : (["ผู้สั่งซื้อ", "ผู้ขาย", "ผู้อนุมัติ"] as const));
  const companySignIndex = input.companySignatureIndex ?? 0;
  return labels.map((label, index) => ({
    label,
    name: index === companySignIndex ? input.company.buyerName.trim() : "",
    signaturePng: index === companySignIndex ? input.signaturePng ?? null : null,
  })) as [PoSignatureSlot, PoSignatureSlot, PoSignatureSlot];
}

export async function signatureSlotsFromDrafts(
  drafts: [SignatureSlotEditorDraft, SignatureSlotEditorDraft, SignatureSlotEditorDraft],
): Promise<[PoSignatureSlot, PoSignatureSlot, PoSignatureSlot]> {
  const rows = await Promise.all(
    drafts.map(async (draft) => ({
      label: draft.label.trim(),
      name: draft.name.trim(),
      signaturePng: draft.signature ? new Uint8Array(await draft.signature.arrayBuffer()) : null,
    })),
  );
  return rows as [PoSignatureSlot, PoSignatureSlot, PoSignatureSlot];
}