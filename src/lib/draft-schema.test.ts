import { describe, expect, it } from "vitest";
import { draftSchema } from "@/lib/draft-schema";

const hash = "a".repeat(64);

function draft(overrides: Record<string, unknown> = {}) {
  return {
    docId: "11111111-2222-4333-8444-555555555555",
    docType: "quote",
    docNumber: "SPM-QUO-2026-0891",
    docDate: "",
    supplierName: "บริษัท สยาม พรีซิชั่น เฮฟวี่ แมชชีนเนอรี่ จำกัด",
    vatMode: "exclusive",
    billDiscount: "0",
    statedTotal: "5317900.00",
    currency: "THB",
    source: "pdf",
    contentHash: `${hash}:0`,
    note: "ดึงรายการด้วย anydoc",
    lines: [
      {
        rowId: "pipe-1",
        name: "เครื่องกัด ".repeat(80),
        quantity: "1",
        unit: "เครื่อง",
        amount: "4200000.00",
        freeQuantity: "0",
        isFreeGift: false,
        sku: "SPM-5AX-850V",
        spec: "",
        unitPrice: "4200000.00",
        lineDiscount: "",
        vatRate: "",
      },
    ],
    ...overrides,
  };
}

describe("draftSchema", () => {
  it("accepts a bundled quotation split from one PDF", () => {
    const parsed = draftSchema.safeParse(draft());
    expect(parsed.success).toBe(true);
  });

  it("accepts a second copy of the same file", () => {
    const parsed = draftSchema.safeParse(
      draft({ contentHash: `${hash}:11111111-2222-4333-8444-555555555555` }),
    );
    expect(parsed.success).toBe(true);
  });

  it("rejects a content hash that is not a file digest", () => {
    const parsed = draftSchema.safeParse(draft({ contentHash: "not-a-hash" }));
    expect(parsed.success).toBe(false);
  });
});
