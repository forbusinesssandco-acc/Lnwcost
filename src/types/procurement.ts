import type { ListedPartyOffice } from "@/lib/party-branch";

export type VatMode = "inclusive" | "exclusive" | "none";

export type DocType = "quote" | "bill";

export type SourceKind = "camera" | "image" | "pdf" | "xlsx" | "csv" | "document" | "manual";

export type QueueStatus = "queued" | "processing" | "synced" | "failed";

export interface DraftLine {
  rowId: string;
  name: string;
  quantity: string;
  unit: string;
  amount: string;
  freeQuantity: string;
  isFreeGift: boolean;
  giftOfRowId?: string;
  sku?: string;
  spec?: string;
  unitPrice?: string;
  lineDiscount?: string;
  vatRate?: string;
}

export interface DraftPayment {
  rowId: string;
  bankName: string;
  accountType: string;
  accountNumber: string;
  accountName: string;
}

export interface DraftDocument {
  docId: string;
  docType: DocType;
  docNumber: string;
  docDate: string;
  supplierName: string;
  vatMode: VatMode;
  billDiscount: string;
  statedTotal: string;
  currency: "THB";
  source: SourceKind;
  contentHash: string;
  note: string;
  lines: DraftLine[];
  sellerAddress?: string;
  sellerBranch?: string;
  sellerBranchCode?: string;
  sellerBranchExtra?: string;
  /** หลายบรรทัดสำนักงานในหัวผู้ขาย — ใช้ซิงก์แถว suppliers เพิ่ม */
  sellerListedOffices?: ListedPartyOffice[];
  sellerTaxId?: string;
  sellerPhone?: string;
  sellerMobile?: string;
  sellerEmail?: string;
  sellerWebsite?: string;
  salesperson?: string;
  customerName?: string;
  customerBranch?: string;
  customerBranchCode?: string;
  customerAddress?: string;
  customerTaxId?: string;
  customerPhone?: string;
  customerEmail?: string;
  referenceNo?: string;
  validityText?: string;
  dueDate?: string;
  whtAmount?: string;
  paymentAmount?: string;
  preparedBy?: string;
  preparedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  receivedBy?: string;
  receivedAt?: string;
  payments?: DraftPayment[];
}

export interface AiConsent {
  ocr: boolean;
  match: boolean;
  future: boolean;
}

export const EMPTY_CONSENT: AiConsent = {
  ocr: false,
  match: false,
  future: false,
};

/** ผู้ใช้เปิดความยินยอม AI แบบสวิตช์เดียว (ocr + match พร้อมกัน) */
export function isAiConsentOn(consent: AiConsent): boolean {
  return consent.ocr || consent.match;
}

export function applyAiConsentMaster(on: boolean): AiConsent {
  if (!on) return { ...EMPTY_CONSENT };
  return { ocr: true, match: true, future: false };
}
