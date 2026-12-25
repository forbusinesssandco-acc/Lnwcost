import type { PricingInput } from "@/lib/pricing-engine";
import { vatModeFromAmounts } from "@/lib/parse/vat-mode";
import type { DraftDocument, DraftLine, SourceKind, VatMode } from "@/types/procurement";

export function pricingVatMode(doc: DraftDocument): VatMode {
  if (doc.vatMode === "none") return "none";
  const lineSum = doc.lines.reduce((sum, line) => sum + (Number.parseFloat(line.amount || "0") || 0), 0);
  return vatModeFromAmounts(
    lineSum,
    Number.parseFloat(doc.statedTotal || "0") || 0,
    Number.parseFloat(doc.billDiscount || "0") || 0,
    doc.vatMode,
  );
}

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
    sellerAddress: "",
    sellerBranch: "",
    sellerBranchCode: "",
    sellerBranchExtra: "",
    sellerTaxId: "",
    sellerPhone: "",
    sellerMobile: "",
    sellerEmail: "",
    sellerWebsite: "",
    salesperson: "",
    customerName: "",
    customerBranch: "",
    customerBranchCode: "",
    customerAddress: "",
    customerTaxId: "",
    customerPhone: "",
    customerEmail: "",
    referenceNo: "",
    validityText: "",
    dueDate: "",
    whtAmount: "",
    paymentAmount: "",
    preparedBy: "",
    preparedAt: "",
    approvedBy: "",
    approvedAt: "",
    receivedBy: "",
    receivedAt: "",
    payments: [],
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

export function assignDocumentFacts(draft: DraftDocument, source: Partial<DraftDocument>): void {
  const keys = [
    "sellerAddress",
    "sellerBranch",
    "sellerBranchCode",
    "sellerBranchExtra",
    "sellerTaxId",
    "sellerPhone",
    "sellerMobile",
    "sellerEmail",
    "sellerWebsite",
    "salesperson",
    "customerName",
    "customerBranch",
    "customerBranchCode",
    "customerAddress",
    "customerTaxId",
    "customerPhone",
    "customerEmail",
    "referenceNo",
    "validityText",
    "dueDate",
    "whtAmount",
    "paymentAmount",
    "preparedBy",
    "preparedAt",
    "approvedBy",
    "approvedAt",
    "receivedBy",
    "receivedAt",
  ] as const;
  for (const key of keys) {
    const value = source[key];
    if (value?.trim()) draft[key] = value;
  }
  if (source.payments?.length) draft.payments = source.payments;
  if (source.sellerListedOffices?.length) draft.sellerListedOffices = source.sellerListedOffices;
}

export function readLine(line: Partial<DraftLine> & Pick<DraftLine, "name" | "quantity" | "unit" | "amount">, rowId: string): DraftLine {
  return {
    rowId,
    name: line.name,
    quantity: line.quantity || "0",
    unit: line.unit || "หน่วย",
    amount: String(line.amount ?? "0").replace(/,/g, ""),
    freeQuantity: line.freeQuantity || "0",
    isFreeGift: line.isFreeGift ?? false,
    giftOfRowId: line.giftOfRowId,
    sku: line.sku ?? "",
    spec: line.spec ?? "",
    unitPrice: String(line.unitPrice ?? "").replace(/,/g, ""),
    lineDiscount: String(line.lineDiscount ?? "").replace(/,/g, ""),
    vatRate: line.vatRate ?? "",
  };
}

export function draftToPricing(doc: DraftDocument): PricingInput {
  return {
    vatMode: pricingVatMode(doc),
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
      sku: line.sku,
      ...(line.unitPrice && /^\d+(\.\d+)?$/.test(line.unitPrice) ? { unitPrice: line.unitPrice } : {}),
    })),
  };
}
