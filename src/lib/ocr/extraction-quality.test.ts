import { describe, expect, it } from "vitest";
import { emptyDraft, readLine } from "@/lib/draft";
import {
  extractionIsClear,
  extractionScore,
  imageCaptureReadTrusted,
  needsVisionRead,
  preferExtraction,
} from "@/lib/ocr/extraction-quality";
import type { Extraction } from "@/lib/ai/provider";

function extraction(lines: { name: string; amount: string }[], statedTotal: string): Extraction {
  return {
    supplierName: "ร้านทดสอบ",
    docType: "bill",
    docNumber: "INV-1",
    docDate: "",
    vatMode: "exclusive",
    billDiscount: "0",
    statedTotal,
    sellerAddress: "",
    sellerTaxId: "",
    sellerPhone: "",
    sellerMobile: "",
    sellerEmail: "",
    sellerWebsite: "",
    salesperson: "",
    customerName: "",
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
    lines: lines.map((line) => ({
      ...line,
      quantity: "1",
      unit: "ชิ้น",
      freeQuantity: "0",
      sku: "",
      spec: "",
      unitPrice: "",
      lineDiscount: "",
      vatRate: "",
    })),
  };
}

describe("extractionIsClear", () => {
  it("accepts lines that match the printed total", () => {
    const clear = extraction(
      [
        { name: "น็อต", amount: "1500.00" },
        { name: "สกรู", amount: "2000.00" },
      ],
      "3500.00",
    );
    expect(extractionIsClear(clear)).toBe(true);
  });

  it("accepts a pre-VAT sum against a 7% grand total", () => {
    expect(extractionIsClear(extraction([{ name: "มอเตอร์", amount: "100.00" }], "107.00"))).toBe(true);
  });

  it("rejects a total that the lines do not explain", () => {
    expect(extractionIsClear(extraction([{ name: "น็อต", amount: "10.00" }], "3500.00"))).toBe(false);
    expect(needsVisionRead(extraction([{ name: "น็อต", amount: "10.00" }], "3500.00"))).toBe(true);
  });

  it("does not call Vision when priced lines have no printed total", () => {
    expect(needsVisionRead(extraction([{ name: "น็อต", amount: "1500.00" }], "0"))).toBe(false);
  });

  it("calls Vision when nothing was read", () => {
    expect(needsVisionRead(null)).toBe(true);
    expect(needsVisionRead({ lines: [], statedTotal: "0" })).toBe(true);
  });

  it("keeps the read whose lines agree with the total", () => {
    const weak = extraction([{ name: "ของผิด", amount: "10.00" }], "3500.00");
    const strong = extraction(
      [
        { name: "น็อต", amount: "1500.00" },
        { name: "สกรู", amount: "2000.00" },
      ],
      "3500.00",
    );
    expect(extractionScore(strong)).toBeGreaterThan(extractionScore(weak));
    expect(preferExtraction(weak, strong)?.lines).toHaveLength(2);
    expect(preferExtraction(strong, weak)?.lines).toHaveLength(2);
  });
});

describe("imageCaptureReadTrusted", () => {
  it("rejects total-only Paddle reads so Vision can run", () => {
    const draft = emptyDraft("hash", "image");
    draft.statedTotal = "4615.31";
    expect(imageCaptureReadTrusted(draft)).toBe(false);
  });

  it("accepts priced lines that match the printed total", () => {
    const draft = emptyDraft("hash", "image");
    draft.statedTotal = "4615.31";
    draft.lines = [
      readLine({ name: "GREY PVC", quantity: "2", unit: "แผ่น", amount: "3551.40" }, "stack-1"),
      readLine({ name: "ค่าบริการจัดส่ง", quantity: "1", unit: "เที่ยว", amount: "850.00" }, "stack-2"),
    ];
    expect(imageCaptureReadTrusted(draft)).toBe(true);
  });
});
