import { describe, expect, it } from "vitest";
import { emptyDraft } from "@/lib/draft";
import { preflightCapturedDraft } from "@/lib/sheets/captured-draft-preflight";

function bill() {
  const draft = emptyDraft("hash", "manual", "doc-1");
  draft.supplierName = "ร้านเอ";
  draft.statedTotal = "107";
  draft.vatMode = "exclusive";
  draft.lines = [{ rowId: "l1", name: "น็อต", quantity: "1", unit: "ชิ้น", amount: "100", freeQuantity: "", isFreeGift: false }];
  return draft;
}

describe("preflightCapturedDraft", () => {
  it("lets the sync API accept a named supplier with lines even when review would also pass", () => {
    const result = preflightCapturedDraft(bill(), "sync-api", { createdBy: "u", now: "t" });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.records?.quote.doc_id).toBe("doc-1");
  });

  it("keeps the review gate on a blank supplier name", () => {
    const draft = bill();
    draft.supplierName = "  ";
    const result = preflightCapturedDraft(draft, "review");
    expect(result).toMatchObject({ ok: false, error: "ใส่ชื่อซัพพลายเออร์ก่อนบันทึก" });
  });

  it("fills a missing import supplier from the document number", () => {
    const draft = bill();
    draft.supplierName = "";
    draft.docNumber = "INV-9";
    const result = preflightCapturedDraft(draft, "import", { createdBy: "u", now: "t" });
    expect(result.ok).toBe(true);
    expect(draft.supplierName).toBe("INV-9");
  });
});
