import { draftToPricing } from "@/lib/draft";
import { priceBill, type PricingResult } from "@/lib/pricing-engine";

import { partyIdFromNameAndBranch } from "@/lib/sheets/ids";
import { buildSyncRecords, type SyncRecords } from "@/lib/sheets/rows";
import { issueMessages } from "@/utils/pricing-copy";
import type { DraftDocument } from "@/types/procurement";

export type CapturedDraftSyncPolicy = "sync-api" | "import" | "review";

export type CapturedDraftPreflight =
  | { ok: true; draft: DraftDocument; pricing: PricingResult; records?: SyncRecords }
  | { ok: false; error: string; pricing: PricingResult; issues?: PricingResult["issues"] };

export function preflightCapturedDraft(
  draft: DraftDocument,
  policy: CapturedDraftSyncPolicy,
  meta?: { createdBy: string; now: string },
): CapturedDraftPreflight {
  if (policy === "import") {
    if (!draft.supplierName.trim() && !draft.docNumber.trim()) {
      return { ok: false, error: "ไม่พบชื่อซัพพลายเออร์หรือเลขที่ใบ", pricing: priceBill(draftToPricing(draft)) };
    }
    if (!draft.supplierName.trim()) draft.supplierName = draft.docNumber.trim();
  }

  const pricing = priceBill(draftToPricing(draft));

  if (policy === "review") {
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

  if (policy === "sync-api") {
    if (!draft.supplierName && pricing.lines.length === 0) {
      return { ok: false, error: "ใส่ชื่อซัพพลายเออร์ก่อนบันทึก", pricing };
    }
    if (!pricing.canSync) {
      return {
        ok: false,
        error: issueMessages(pricing)[0] ?? "ยอดไม่ตรงบิล ยังบันทึกไม่ได้",
        pricing,
        issues: pricing.issues,
      };
    }
  } else if (!pricing.canSync) {
    return { ok: false, error: "ยอดไม่ครบ ยังบันทึกไม่ได้", pricing };
  }

  if (!meta) return { ok: true, draft, pricing };
  return {
    ok: true,
    draft,
    pricing,
    records: buildSyncRecords(draft, pricing, {
      createdBy: meta.createdBy,
      supplierId:
        policy === "import"
          ? partyIdFromNameAndBranch(draft.supplierName, draft.sellerBranch ?? "", draft.sellerBranchCode ?? "")
          : draft.supplierName.trim()
            ? partyIdFromNameAndBranch(draft.supplierName, draft.sellerBranch ?? "", draft.sellerBranchCode ?? "")
            : "",
      now: meta.now,
    }),
  };
}
