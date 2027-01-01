import { draftToPricing } from "@/lib/draft";
import { priceBill, type PricingResult } from "@/lib/pricing-engine";
import { issueMessages } from "@/utils/pricing-copy";
import type { DraftDocument } from "@/types/procurement";

export type CapturedDraftReviewPreflight =
  | { ok: true; draft: DraftDocument; pricing: PricingResult }
  | { ok: false; error: string; pricing: PricingResult };

/** Client-safe review queue preflight — no sheet row ids / node:crypto. */
export function preflightCapturedDraftReview(draft: DraftDocument): CapturedDraftReviewPreflight {
  const pricing = priceBill(draftToPricing(draft));
  if (!pricing.canSync || !draft.supplierName.trim()) {
    return {
      ok: false,
      error: !draft.supplierName.trim()
        ? "ใส่ชื่อซัพพลายเออร์ก่อนบันทึก"
        : issueMessages(pricing)[0] ?? "ยังบันทึกไม่ได้",
      pricing,
    };
  }
  return { ok: true, draft, pricing };
}