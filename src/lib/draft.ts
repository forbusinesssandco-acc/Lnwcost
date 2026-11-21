import type { PricingInput } from "@/lib/pricing-engine";
import type { DraftDocument, DraftLine, SourceKind } from "@/types/procurement";

export function emptyDraft(hash: string, source: SourceKind, docId = crypto.randomUUID()): DraftDocument {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return {
    docId,
    docType: "bill",
    docNumber: "",
    docDate: `${today.getFullYear()}-${month}-${day}`,
    supplierName: "",
    vatMode: "exclusive",
    billDiscount: "0",
    statedTotal: "0",
    currency: "THB",
    source,
    contentHash: hash,
    note: "",
    lines: [],
  };
}

export function newLine(): DraftLine {
  return {
    rowId: `line-${crypto.randomUUID().slice(0, 8)}`,
    name: "",
    quantity: "1",
    unit: "ชิ้น",
    amount: "0",
    freeQuantity: "0",
    isFreeGift: false,
  };
}

export function draftToPricing(doc: DraftDocument): PricingInput {
  return {
    vatMode: doc.vatMode,
    billDiscount: doc.billDiscount || "0",
    statedTotal: doc.statedTotal || "0",
    lines: doc.lines.map((line) => ({
      rowId: line.rowId,
      name: line.name,
      quantity: line.quantity || "0",
      unit: line.unit || "หน่วย",
      amount: line.amount || "0",
      freeQuantity: line.freeQuantity || "0",
      isFreeGift: line.isFreeGift,
      giftOfRowId: line.giftOfRowId,
    })),
  };
}
