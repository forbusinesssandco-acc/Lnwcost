import { describe, expect, it } from "vitest";
import { detachOwnCompany } from "@/lib/companies/own-party";
import { queueRecordToQuoteView } from "@/lib/home-import/quote-view";
import type { QueueRecord } from "@/lib/offline/db";

const companies = [{ legalName: "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด", taxId: "0105569018211" }];

function queueFromDraft(draft: QueueRecord["draft"]): QueueRecord {
  return {
    id: "q1",
    accountId: "test",
    hash: draft.contentHash,
    status: "queued",
    fileName: "in.pdf",
    mimeType: "application/pdf",
    draft,
    updatedAt: "",
  };
}

describe("queueRecordToQuoteView import display", () => {
  it("shows printed unit and line amounts and swaps own company to customer party", () => {
    const detached = detachOwnCompany(
      {
        docId: "d1",
        docType: "bill",
        docNumber: "IN-1",
        docDate: "2026-11-26",
        supplierName: "บริษัท โฟร์ เอ็นจิเนียริ่ง โซลูชั่นส์ จำกัด",
        sellerTaxId: "0105569018211",
        customerName: "บริษัท ข้าวหลามไดร์ฟวิ่งเร้นจ์ จำกัด",
        customerTaxId: "0205569043983",
        vatMode: "exclusive",
        billDiscount: "0",
        statedTotal: "535000",
        currency: "THB",
        source: "pdf",
        contentHash: "h",
        note: "",
        lines: [
          {
            rowId: "r1",
            name: "งานจัดส่ง",
            quantity: "1",
            unit: "งาน",
            unitPrice: "500000.00",
            amount: "500000.00",
            freeQuantity: "0",
            isFreeGift: false,
          },
        ],
      },
      companies,
    );
    const view = queueRecordToQuoteView(
      queueFromDraft(detached),
      companies,
    );
    expect(view.seller).toContain("ข้าวหลาม");
    expect(view.lines[0]!.unitPrice).toBe("500,000.00");
    expect(view.lines[0]!.lineAmount).toBe("500,000.00");
    expect(view.totalLabel).toBe("535,000.00");
  });

  it("uses stated grand total on the compare card when lines are pre-VAT", () => {
    const view = queueRecordToQuoteView(
      queueFromDraft({
        docId: "d2",
        docType: "quote",
        docNumber: "PQT-1",
        docDate: "2026-09-22",
        supplierName: "คุณเอก",
        vatMode: "exclusive",
        billDiscount: "0",
        statedTotal: "3350000",
        currency: "THB",
        source: "pdf",
        contentHash: "h2",
        note: "",
        lines: [
          { rowId: "1", name: "งาน 1", quantity: "1", unit: "งวด", unitPrice: "630000", amount: "630000", freeQuantity: "0", isFreeGift: false },
          { rowId: "2", name: "งาน 2", quantity: "1", unit: "งวด", unitPrice: "1000000", amount: "1000000", freeQuantity: "0", isFreeGift: false },
          { rowId: "3", name: "งาน 3", quantity: "1", unit: "งวด", unitPrice: "1000000", amount: "1000000", freeQuantity: "0", isFreeGift: false },
          { rowId: "4", name: "งาน 4", quantity: "1", unit: "งวด", unitPrice: "500841.12", amount: "500841.12", freeQuantity: "0", isFreeGift: false },
        ],
      }),
      companies,
    );
    expect(view.total).toBe(3350000);
    expect(view.totalLabel).toBe("3,350,000.00");
  });
});