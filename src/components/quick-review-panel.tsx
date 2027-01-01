"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/app-state";
import { ChevronEnd } from "@/components/icons";
import { PageFeedback } from "@/components/page-feedback";
import { inferNoticeKind } from "@/lib/notice-kind";
import { SheetSuggest } from "@/components/sheet-suggest";
import { Button, Field, OverlayCloseIconButton, TextInput, ThaiDateInput } from "@/components/ui";
import { addressTextareaClass } from "@/components/ui-surface";
import { addressColumns } from "@/lib/geo/structured-address";
import { useSheetCatalog } from "@/hooks/use-sheet-catalog";
import { draftPartyFieldsForDisplay, draftPartyFieldsForStorage } from "@/lib/draft-party-identifiers";
import { formatThaiPhone } from "@/lib/format/thai-phone";
import { formatThaiTaxId } from "@/lib/format/thai-tax-id";
import { contactPersonOnly } from "@/lib/parties/seller-from-draft";
import { draftToPricing, pricingVatMode } from "@/lib/draft";
import { getQueueItem, putQueueItem } from "@/lib/offline/db";
import { priceBill } from "@/lib/pricing-engine";
import { preflightCapturedDraftReview } from "@/lib/sheets/captured-draft-preflight-review";
import type { DraftDocument } from "@/types/procurement";
import { headerLabelTh } from "@/constants/sheet-labels";
import { issueMessages } from "@/utils/pricing-copy";

const reviewDocTypeLabels = { quote: "ใบเสนอราคา", bill: "ไม่ใช่ใบเสนอราคา" } as const;

export function QuickReviewPanel({
  queueId,
  layout = "page",
  onSynced,
  onLeave,
}: {
  queueId: string;
  layout?: "page" | "inline" | "bento";
  onSynced?: () => void;
  /** ปิดหน้าตรวจ — ควรเก็บแบบร่างลงคิวก่อนออก */
  onLeave?: () => void;
}) {
  const app = useApp();
  const { suppliers } = useSheetCatalog(app.signedIn, app.spreadsheetId);
  const [draft, setDraft] = useState<DraftDocument | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const pricing = useMemo(() => (draft ? priceBill(draftToPricing(draft)) : null), [draft]);

  useEffect(() => {
    if (!queueId || !app.signedIn) {
      queueMicrotask(() => { setDraft(null); });
      return;
    }
    void getQueueItem(queueId).then((item) => {
      if (!item || item.accountId !== app.accountId) {
        setDraft(null);
        return;
      }
      setDraft(item.draft ? draftPartyFieldsForDisplay(item.draft) : null);
      if (item.error) setMessage(item.error);
    });
  }, [queueId, app.signedIn, app.accountId]);

  async function save(syncNow: boolean) {
    if (!draft || !pricing) return;
    setSaving(true);
    try {
      const existing = await getQueueItem(queueId);
      if (!existing || existing.accountId !== app.accountId) {
        setMessage("ไม่พบเอกสารในคิวของบัญชีนี้");
        setSaving(false);
        return;
      }
      const base = {
        id: queueId,
        accountId: app.accountId,
        hash: draft.contentHash,
        fileName: existing?.fileName ?? "",
        mimeType: existing?.mimeType ?? "",
        blob: existing?.blob,
        draft: draftPartyFieldsForStorage({ ...draft, vatMode: pricingVatMode(draft) }),
        updatedAt: new Date().toISOString(),
      };
      const prepared = preflightCapturedDraftReview({ ...draft, vatMode: pricingVatMode(draft) });
      if (!prepared.ok) {
        await putQueueItem({ ...base, status: "queued", error: undefined });
        setMessage(prepared.error);
        return;
      }
      if (!syncNow || !app.online || !app.signedIn || !app.spreadsheetId) {
        await putQueueItem({ ...base, status: "queued" });
        setMessage("เก็บในเครื่องแล้ว กดบันทึกเมื่อต้องการเขียนขึ้นชีต");
        return;
      }
      const response = await fetch("/api/sheets/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spreadsheetId: app.spreadsheetId,
          draft: draftPartyFieldsForStorage({ ...draft, vatMode: pricingVatMode(draft) }),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      await putQueueItem({
        ...base,
        status: response.ok ? "synced" : "failed",
        blob: existing?.blob,
        previewBlob: existing?.previewBlob ?? existing?.blob,
        error: data.error,
      });
      setMessage(response.ok ? "เขียนชีตแล้ว เทียบราคาด้านล่างอัปเดตแล้ว" : data.error ?? "บันทึกไม่สำเร็จ");
      await app.refreshQueue();
      if (response.ok) {
        const { invalidateSpreadsheetClientCache } = await import("@/lib/sheets/client-fetch-cache");
        invalidateSpreadsheetClientCache(app.spreadsheetId);
        onSynced?.();
      }
    } finally {
      setSaving(false);
    }
  }

  async function leaveReview() {
    if (!onLeave || saving) return;
    if (draft) {
      setSaving(true);
      try {
        await save(false);
      } finally {
        setSaving(false);
      }
    }
    onLeave();
  }

  if (!draft || !pricing) {
    return <p className="text-sm text-muted">{queueId ? "กำลังเปิดเอกสาร…" : "เลือกจากคิวหรืออัปโหลดใหม่"}</p>;
  }

  const warnings = issueMessages(pricing);
  const addressWarning = (raw = "") =>
    raw.trim() && !Object.keys(addressColumns(raw)).length ? "แยกที่อยู่ไม่ได้ โปรดตรวจสอบกับต้นฉบับ" : "";
  const sellerWarning = addressWarning(draft.sellerAddress);
  const form = (
    <div
      className={`space-y-4 ${
        layout === "bento"
          ? ""
          : layout === "inline"
            ? "glass rounded-3xl p-4"
            : "glass-card rounded-3xl p-4"
      }`}
    >
      {onLeave ? (
        <div className={`flex gap-2 ${layout === "page" ? "justify-end" : "flex-wrap items-center justify-between"}`}>
          {layout === "page" ? null : <h2 className="font-normal leading-6">ตรวจสอบรายละเอียด</h2>}
          <OverlayCloseIconButton disabled={saving} onClick={() => void leaveReview()} />
        </div>
      ) : layout !== "page" ? (
        <h2 className="font-normal leading-6">ตรวจสอบรายละเอียด</h2>
      ) : null}
      <fieldset>
        <legend className="mb-2 text-sm font-normal">ชนิดเอกสาร</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["quote", "bill"] as const).map((value) => (
            <label key={value} className="glass-chip spring flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm">
              <input
                type="radio"
                name={`doc-type-${queueId}`}
                checked={draft.docType === value}
                onChange={() => setDraft({ ...draft, docType: value })}
              />
              {reviewDocTypeLabels[value]}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="ซัพพลายเออร์" htmlFor={`review-supplier-${queueId}`}>
        <SheetSuggest
          inputId={`review-supplier-${queueId}`}
          inputName="vendor_organization"
          autoComplete="organization"
          value={draft.supplierName}
          options={suppliers}
          onChange={(supplierName) => setDraft({ ...draft, supplierName })}
          onPick={(party) => {
            setDraft({
              ...draft,
              supplierName: party.name,
              sellerAddress: party.address || draft.sellerAddress,
              sellerTaxId: party.taxId ? formatThaiTaxId(party.taxId) : draft.sellerTaxId,
              sellerPhone: party.phone ? formatThaiPhone(party.phone) : draft.sellerPhone,
              salesperson: party.contact ? contactPersonOnly(party.contact) : draft.salesperson,
            });
          }}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="เลขที่เอกสาร">
          <TextInput value={draft.docNumber} onChange={(event) => setDraft({ ...draft, docNumber: event.target.value })} />
        </Field>
        <Field label="วันที่">
          <ThaiDateInput value={draft.docDate} onChange={(docDate) => setDraft({ ...draft, docDate })} />
        </Field>
      </div>
      <details className="group/fold rounded-2xl" open>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm">
          ที่อยู่และผู้ติดต่อ
          {sellerWarning && <span className="text-sm text-muted">ตรวจสอบที่อยู่</span>}
          <ChevronEnd className="transition-transform group-open/fold:rotate-90" />
        </summary>
        <div className="grid grid-cols-1 gap-3 pt-3 sm:grid-cols-2">
          <Field label="สาขาผู้ขาย">
            <TextInput
              placeholder="สำนักงานใหญ่ หรือ สาขาที่ 00001"
              value={draft.sellerBranch ?? ""}
              onChange={(event) => setDraft({ ...draft, sellerBranch: event.target.value })}
            />
          </Field>
          <Field label="รหัสสาขาผู้ขาย">
            <TextInput
              className="num"
              placeholder="00000"
              value={draft.sellerBranchCode ?? ""}
              onChange={(event) => setDraft({ ...draft, sellerBranchCode: event.target.value })}
            />
          </Field>
          <Field label={headerLabelTh("seller_address")} error={sellerWarning}>
            <textarea className={addressTextareaClass} rows={3} value={draft.sellerAddress ?? ""} onChange={(event) => setDraft({ ...draft, sellerAddress: event.target.value })} />
          </Field>
          <Field label="สาขาหรือที่อยู่อื่นบนใบ">
            <textarea
              className={addressTextareaClass}
              rows={3}
              value={draft.sellerBranchExtra ?? ""}
              onChange={(event) => setDraft({ ...draft, sellerBranchExtra: event.target.value })}
            />
          </Field>
          <Field label={headerLabelTh("seller_tax_id")}>
            <TextInput
              className="num"
              value={draft.sellerTaxId ?? ""}
              onChange={(event) => setDraft({ ...draft, sellerTaxId: formatThaiTaxId(event.target.value) })}
            />
          </Field>
          <Field label={headerLabelTh("seller_phone")}>
            <TextInput
              value={draft.sellerPhone ?? ""}
              onChange={(event) => setDraft({ ...draft, sellerPhone: formatThaiPhone(event.target.value) })}
            />
          </Field>
          <Field label={headerLabelTh("seller_mobile")}>
            <TextInput
              value={draft.sellerMobile ?? ""}
              onChange={(event) => setDraft({ ...draft, sellerMobile: formatThaiPhone(event.target.value) })}
            />
          </Field>
          <Field label={headerLabelTh("seller_email")}>
            <TextInput value={draft.sellerEmail ?? ""} onChange={(event) => setDraft({ ...draft, sellerEmail: event.target.value })} />
          </Field>
          <Field label={headerLabelTh("seller_website")}>
            <TextInput value={draft.sellerWebsite ?? ""} onChange={(event) => setDraft({ ...draft, sellerWebsite: event.target.value })} />
          </Field>
          <Field label={headerLabelTh("salesperson")}>
            <TextInput value={draft.salesperson ?? ""} onChange={(event) => setDraft({ ...draft, salesperson: event.target.value })} />
          </Field>
        </div>
      </details>
      {warnings.map((warning) => (
        <p key={warning} className="rounded-2xl bg-amber/10 p-3 text-sm text-amber">
          {warning}
        </p>
      ))}
      {message && inferNoticeKind(message) !== "success" ? (
        <PageFeedback message={message} onDismiss={() => setMessage("")} />
      ) : null}
      {layout === "inline" ? (
        <Button
          className="w-full"
          disabled={saving || !pricing.canSync || !draft.supplierName.trim()}
          onClick={() => void save(true)}
        >
          {saving
            ? "กำลังบันทึก…"
            : pricing.canSync && draft.supplierName.trim()
              ? "บันทึกใบขึ้นชีต"
              : "ยังบันทึกใบไม่ได้"}
        </Button>
      ) : null}
    </div>
  );

  return (
    <>
      <div className={layout === "page" ? "space-y-4" : undefined}>{form}</div>
      {message && inferNoticeKind(message) === "success" ? (
        <PageFeedback message={message} onDismiss={() => setMessage("")} />
      ) : null}
    </>
  );
}