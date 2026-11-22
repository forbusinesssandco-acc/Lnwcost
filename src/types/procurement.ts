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
