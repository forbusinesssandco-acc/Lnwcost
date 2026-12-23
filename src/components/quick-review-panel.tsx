"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/app-state";
import { PriceTicket } from "@/components/price-ticket";
import { ChevronEnd, DeleteTrashGlyph, UiIcons } from "@/components/icons";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PageFeedback } from "@/components/page-feedback";
import { inferNoticeKind } from "@/lib/notice-kind";
import { SheetSuggest } from "@/components/sheet-suggest";
import { Button, Field, IconActionButton, TextInput, ThaiDateInput } from "@/components/ui";
import { focusRing } from "@/components/ui-surface";
import { addressColumns } from "@/lib/geo/structured-address";
import { useSheetCatalog } from "@/hooks/use-sheet-catalog";
import { draftPartyFieldsForDisplay, draftPartyFieldsForStorage } from "@/lib/draft-party-identifiers";
import { formatThaiPhone } from "@/lib/format/thai-phone";
import { formatThaiTaxId } from "@/lib/format/thai-tax-id";
import { contactPersonOnly } from "@/lib/parties/seller-from-draft";
import { draftToPricing, newLine } from "@/lib/draft";
import { getQueueItem, putQueueItem } from "@/lib/offline/db";
import { priceBill } from "@/lib/pricing-engine";
import { preflightCapturedDraft } from "@/lib/sheets/captured-draft-preflight";
import type { DraftDocument, DraftLine, DraftPayment, VatMode } from "@/types/procurement";
import { formatBaht } from "@/utils/format";
import { headerLabelTh } from "@/constants/sheet-labels";
import { issueMessages } from "@/utils/pricing-copy";

const units = ["ชิ้น", "ตัว", "กก.", "กรัม", "ลิตร", "มล.", "เมตร", "ชั่วโมง", "นาที", "งาน", "ชุด"];

export function QuickReviewPanel({
  queueId,
  layout = "page",
  onSynced,
}: {
  queueId: string;
  layout?: "page" | "inline" | "bento";
  onSynced?: () => void;
}) {
  const app = useApp();
  const { suppliers } = useSheetCatalog(app.signedIn, app.spreadsheetId);
  const [draft, setDraft] = useState<DraftDocument | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmRemoveLineId, setConfirmRemoveLineId] = useState<string | null>(null);
  const [confirmRemovePaymentId, setConfirmRemovePaymentId] = useState<string | null>(null);
  const pricing = useMemo(() => (draft ? priceBill(draftToPricing(draft)) : null), [draft]);

  useEffect(() => {
    if (!queueId || !app.signedIn) {
      queueMicrotask(() => { setDraft(null); });
      return;
    }
    void getQueueItem(queueId).then((item) => {
      setDraft(item?.draft ? draftPartyFieldsForDisplay(item.draft) : null);
      if (item?.error) setMessage(item.error);
    });
  }, [queueId, app.signedIn]);

  function patchLine(rowId: string, patch: Partial<DraftLine>) {
    setDraft((current) =>
      current
        ? { ...current, lines: current.lines.map((line) => (line.rowId === rowId ? { ...line, ...patch } : line)) }
        : current,
    );
  }

  function patchPayment(rowId: string, patch: Partial<DraftPayment>) {
    setDraft((current) =>
      current
        ? {
            ...current,
            payments: (current.payments ?? []).map((payment) => (payment.rowId === rowId ? { ...payment, ...patch } : payment)),
          }
        : current,
    );
  }

  async function saveSupplierToSheet() {
    if (!draft) return;
    if (!draft.supplierName.trim()) {
      setMessage("ใส่ชื่อซัพพลายเออร์ก่อนบันทึก");
      return;
    }
    if (!app.online || !app.signedIn || !app.spreadsheetId) {
      setMessage("ล็อกอินและเชื่อมชีตก่อนบันทึกซัพพลายเออร์");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/sheets/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spreadsheetId: app.spreadsheetId,
          supplier: {
            supplierName: draft.supplierName,
            sellerTaxId: draft.sellerTaxId,
            sellerAddress: draft.sellerAddress,
            sellerPhone: draft.sellerPhone,
            sellerMobile: draft.sellerMobile,
            sellerEmail: draft.sellerEmail,
            sellerWebsite: draft.sellerWebsite,
          },
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; unchanged?: boolean };
      if (!response.ok) {
        setMessage(data.error ?? "บันทึกซัพพลายเออร์ไม่สำเร็จ");
        return;
      }
      setMessage(data.unchanged ? "ข้อมูลซัพพลายเออร์เหมือนในชีตแล้ว" : "บันทึกซัพพลายเออร์ลงแท็บ suppliers แล้ว (ยังไม่บันทึกใบ)");
    } finally {
      setSaving(false);
    }
  }

  async function save(syncNow: boolean) {
    if (!draft || !pricing) return;
    setSaving(true);
    try {
      const existing = await getQueueItem(queueId);
      const base = {
        id: queueId,
        accountId: app.accountId,
        hash: draft.contentHash,
        fileName: existing?.fileName ?? "",
        mimeType: existing?.mimeType ?? "",
        blob: existing?.blob,
        draft: draftPartyFieldsForStorage(draft),
        updatedAt: new Date().toISOString(),
      };
      const prepared = preflightCapturedDraft(draft, "review");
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
          draft: draftPartyFieldsForStorage(draft),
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

  if (!draft || !pricing) {
    return <p className="text-sm text-muted">{queueId ? "กำลังเปิดเอกสาร…" : "เลือกจากคิวหรืออัปโหลดใหม่"}</p>;
  }

  const warnings = issueMessages(pricing);
  const addressWarning = (raw = "") =>
    raw.trim() && !Object.keys(addressColumns(raw)).length ? "แยกที่อยู่ไม่ได้ โปรดตรวจสอบกับต้นฉบับ" : "";
  const sellerWarning = addressWarning(draft.sellerAddress);
  const customerWarning = addressWarning(draft.customerAddress);
  const addressClass = `glass-chip w-full min-h-12 rounded-xl px-3 py-2 text-base text-ink ${focusRing}`;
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-normal">ตรวจใบและยอด</h2>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.docType === "quote"}
            onChange={(event) => setDraft({ ...draft, docType: event.target.checked ? "quote" : "bill" })}
          />
          เป็นใบเสนอราคา
        </label>
      </div>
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
      <fieldset>
        <legend className="mb-2 text-sm font-normal">ภาษีมูลค่าเพิ่ม</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(
            [
              ["exclusive", "ราคาไม่รวมภาษี 7%"],
              ["inclusive", "ราคารวมภาษี 7%"],
              ["none", "ไม่มีภาษี"],
            ] as [VatMode, string][]
          ).map(([value, label]) => (
            <label key={value} className="glass-chip spring flex min-h-12 items-center gap-2 rounded-xl px-3">
              <input
                type="radio"
                name={`vat-${queueId}`}
                checked={draft.vatMode === value}
                onChange={() => setDraft({ ...draft, vatMode: value })}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Field label="ส่วนลดท้ายบิล">
          <TextInput className="num" inputMode="decimal" value={draft.billDiscount} onChange={(event) => setDraft({ ...draft, billDiscount: event.target.value })} />
        </Field>
        <Field label="ยอดบิลตามเอกสาร">
          <TextInput className="num" inputMode="decimal" value={draft.statedTotal} onChange={(event) => setDraft({ ...draft, statedTotal: event.target.value })} />
        </Field>
      </div>
      <details className="group/fold rounded-2xl">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm">
          ที่อยู่และผู้ติดต่อ
          {(sellerWarning || customerWarning) && <span className="text-sm text-muted">ตรวจสอบที่อยู่</span>}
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
          <Field label="ชื่อสาขาผู้ขาย">
            <TextInput
              placeholder="ลาดกระบัง"
              value={draft.sellerBranchName ?? ""}
              onChange={(event) => setDraft({ ...draft, sellerBranchName: event.target.value })}
            />
          </Field>
          <Field label="สาขาหรือที่อยู่อื่นบนใบ">
            <textarea
              className={addressClass}
              rows={2}
              value={draft.sellerBranchExtra ?? ""}
              onChange={(event) => setDraft({ ...draft, sellerBranchExtra: event.target.value })}
            />
          </Field>
          <Field label={headerLabelTh("seller_address")} error={sellerWarning}>
            <textarea className={addressClass} rows={3} value={draft.sellerAddress ?? ""} onChange={(event) => setDraft({ ...draft, sellerAddress: event.target.value })} />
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
          <Field label={headerLabelTh("customer_name")}>
            <TextInput value={draft.customerName ?? ""} onChange={(event) => setDraft({ ...draft, customerName: event.target.value })} />
          </Field>
          <Field label="สาขาผู้ซื้อ">
            <TextInput
              placeholder="สำนักงานใหญ่ หรือ สาขาที่ 00001"
              value={draft.customerBranch ?? ""}
              onChange={(event) => setDraft({ ...draft, customerBranch: event.target.value })}
            />
          </Field>
          <Field label="รหัสสาขาผู้ซื้อ">
            <TextInput
              className="num"
              placeholder="00000"
              value={draft.customerBranchCode ?? ""}
              onChange={(event) => setDraft({ ...draft, customerBranchCode: event.target.value })}
            />
          </Field>
          <Field label="ชื่อสาขาผู้ซื้อ">
            <TextInput
              placeholder="ลาดกระบัง"
              value={draft.customerBranchName ?? ""}
              onChange={(event) => setDraft({ ...draft, customerBranchName: event.target.value })}
            />
          </Field>
          <Field label={headerLabelTh("customer_address")} error={customerWarning}>
            <textarea className={addressClass} rows={3} value={draft.customerAddress ?? ""} onChange={(event) => setDraft({ ...draft, customerAddress: event.target.value })} />
          </Field>
          <Field label={headerLabelTh("customer_tax_id")}>
            <TextInput
              className="num"
              value={draft.customerTaxId ?? ""}
              onChange={(event) => setDraft({ ...draft, customerTaxId: formatThaiTaxId(event.target.value) })}
            />
          </Field>
          <Field label={headerLabelTh("customer_phone")}>
            <TextInput
              value={draft.customerPhone ?? ""}
              onChange={(event) => setDraft({ ...draft, customerPhone: formatThaiPhone(event.target.value) })}
            />
          </Field>
          <Field label={headerLabelTh("customer_email")}>
            <TextInput value={draft.customerEmail ?? ""} onChange={(event) => setDraft({ ...draft, customerEmail: event.target.value })} />
          </Field>
        </div>
        <p className="pt-2 text-xs text-muted">บันทึกเฉพาะแท็บซัพพลายเออร์ ไม่สร้างแถวในใบนำเข้า (quotes_and_bills)</p>
        <Button
          variant="quiet"
          className="w-full sm:w-auto"
          disabled={saving || !draft.supplierName.trim()}
          onClick={() => void saveSupplierToSheet()}
        >
          {saving
            ? "กำลังบันทึก…"
            : draft.supplierName.trim()
              ? "บันทึกซัพพลายเออร์"
              : "ใส่ชื่อซัพพลายเออร์ก่อน"}
        </Button>
      </details>
      <details className="group/fold rounded-2xl">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm">
          บัญชีธนาคาร
          <ChevronEnd className="transition-transform group-open/fold:rotate-90" />
        </summary>
        <div className="space-y-3 pt-3">
          {(draft.payments ?? []).map((payment) => (
            <div key={payment.rowId} className="grid grid-cols-2 gap-3">
              <Field label="ธนาคาร">
                <TextInput value={payment.bankName} onChange={(event) => patchPayment(payment.rowId, { bankName: event.target.value })} />
              </Field>
              <Field label="ประเภทบัญชี">
                <TextInput value={payment.accountType} onChange={(event) => patchPayment(payment.rowId, { accountType: event.target.value })} />
              </Field>
              <Field label="เลขบัญชี">
                <TextInput className="num" value={payment.accountNumber} onChange={(event) => patchPayment(payment.rowId, { accountNumber: event.target.value })} />
              </Field>
              <Field label="ชื่อบัญชี">
                <TextInput value={payment.accountName} onChange={(event) => patchPayment(payment.rowId, { accountName: event.target.value })} />
              </Field>
              <Button
                type="button"
                variant="danger"
                className="min-h-11 rounded-2xl px-3 text-sm"
                onClick={() => setConfirmRemovePaymentId(payment.rowId)}
              >
                <DeleteTrashGlyph size={16} />
                ลบบัญชีนี้
              </Button>
            </div>
          ))}
          <Button
            variant="quiet"
            onClick={() =>
              setDraft({
                ...draft,
                payments: [
                  ...(draft.payments ?? []),
                  { rowId: `pay-${crypto.randomUUID().slice(0, 8)}`, bankName: "", accountType: "", accountNumber: "", accountName: "" },
                ],
              })
            }
          >
            เพิ่มบัญชี
          </Button>
        </div>
      </details>
      <details className="group/fold rounded-2xl">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm">
          กำหนดราคาและผู้เซ็น
          <ChevronEnd className="transition-transform group-open/fold:rotate-90" />
        </summary>
        <div className="grid grid-cols-1 gap-3 pt-3 sm:grid-cols-2">
          <Field label="เลขอ้างอิง">
            <TextInput value={draft.referenceNo ?? ""} onChange={(event) => setDraft({ ...draft, referenceNo: event.target.value })} />
          </Field>
          <Field label="กำหนดยืนราคา">
            <TextInput value={draft.validityText ?? ""} onChange={(event) => setDraft({ ...draft, validityText: event.target.value })} />
          </Field>
          <Field label="วันครบกำหนด">
            <ThaiDateInput value={draft.dueDate ?? ""} onChange={(dueDate) => setDraft({ ...draft, dueDate })} />
          </Field>
          <Field label="หัก ณ ที่จ่าย">
            <TextInput className="num" inputMode="decimal" value={draft.whtAmount ?? ""} onChange={(event) => setDraft({ ...draft, whtAmount: event.target.value })} />
          </Field>
          <Field label="ยอดที่ต้องชำระ">
            <TextInput className="num" inputMode="decimal" value={draft.paymentAmount ?? ""} onChange={(event) => setDraft({ ...draft, paymentAmount: event.target.value })} />
          </Field>
          <Field label="ผู้จัดทำ">
            <TextInput value={draft.preparedBy ?? ""} onChange={(event) => setDraft({ ...draft, preparedBy: event.target.value })} />
          </Field>
          <Field label="วันที่จัดทำ">
            <ThaiDateInput value={draft.preparedAt ?? ""} onChange={(preparedAt) => setDraft({ ...draft, preparedAt })} />
          </Field>
          <Field label="ผู้อนุมัติ">
            <TextInput value={draft.approvedBy ?? ""} onChange={(event) => setDraft({ ...draft, approvedBy: event.target.value })} />
          </Field>
          <Field label="วันที่อนุมัติ">
            <ThaiDateInput value={draft.approvedAt ?? ""} onChange={(approvedAt) => setDraft({ ...draft, approvedAt })} />
          </Field>
          <Field label="ผู้รับเอกสาร">
            <TextInput value={draft.receivedBy ?? ""} onChange={(event) => setDraft({ ...draft, receivedBy: event.target.value })} />
          </Field>
          <Field label="วันที่รับ">
            <ThaiDateInput value={draft.receivedAt ?? ""} onChange={(receivedAt) => setDraft({ ...draft, receivedAt })} />
          </Field>
          <Field label="หมายเหตุ">
            <TextInput value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} />
          </Field>
        </div>
      </details>
      {draft.lines.map((line) => {
        const priced = pricing.lines.find((item) => item.rowId === line.rowId);
        return (
          <article key={line.rowId} className="glass-chip space-y-3 rounded-3xl p-3">
            <Field label="รายการ">
              <TextInput value={line.name} onChange={(event) => patchLine(line.rowId, { name: event.target.value })} />
            </Field>
            <Field label="รายละเอียดเพิ่ม">
              <TextInput value={line.spec ?? ""} onChange={(event) => patchLine(line.rowId, { spec: event.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="รหัสสินค้า">
                <TextInput value={line.sku ?? ""} onChange={(event) => patchLine(line.rowId, { sku: event.target.value })} />
              </Field>
              <Field label="ราคา/หน่วยตามใบ">
                <TextInput className="num" inputMode="decimal" value={line.unitPrice ?? ""} onChange={(event) => patchLine(line.rowId, { unitPrice: event.target.value })} />
              </Field>
              <Field label="ส่วนลดรายการ">
                <TextInput className="num" inputMode="decimal" value={line.lineDiscount ?? ""} onChange={(event) => patchLine(line.rowId, { lineDiscount: event.target.value })} />
              </Field>
              <Field label="VAT %">
                <TextInput className="num" inputMode="decimal" value={line.vatRate ?? ""} onChange={(event) => patchLine(line.rowId, { vatRate: event.target.value })} />
              </Field>
              <Field label="จำนวน">
                <TextInput className="num" inputMode="decimal" value={line.quantity} onChange={(event) => patchLine(line.rowId, { quantity: event.target.value })} />
              </Field>
              <Field label="หน่วย">
                <TextInput list={`unit-list-${queueId}`} value={line.unit} onChange={(event) => patchLine(line.rowId, { unit: event.target.value })} />
              </Field>
              <Field label="จำนวนเงิน">
                <TextInput className="num" inputMode="decimal" value={line.amount} onChange={(event) => patchLine(line.rowId, { amount: event.target.value })} />
              </Field>
              <Field label="จำนวนแถม">
                <TextInput className="num" inputMode="decimal" value={line.freeQuantity} onChange={(event) => patchLine(line.rowId, { freeQuantity: event.target.value })} />
              </Field>
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={line.isFreeGift}
                onChange={(event) => patchLine(line.rowId, { isFreeGift: event.target.checked, amount: event.target.checked ? "0" : line.amount })}
              />
              ของแถม
            </label>
            {priced ? <PriceTicket price={priced.effectiveUnitPrice} unit={priced.standardUnit} tone="plain" /> : null}
            <Button
              type="button"
              variant="danger"
              className="min-h-11 rounded-2xl px-3 text-sm"
              onClick={() => setConfirmRemoveLineId(line.rowId)}
            >
              <DeleteTrashGlyph size={16} />
              ลบรายการ
            </Button>
          </article>
        );
      })}
      <datalist id={`unit-list-${queueId}`}>
        {units.map((unit) => (
          <option key={unit} value={unit} />
        ))}
      </datalist>
      <Button variant="quiet" onClick={() => setDraft({ ...draft, lines: [...draft.lines, newLine()] })}>
        เพิ่มรายการ
      </Button>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <p>ก่อนภาษี</p>
        <p className="num text-right">{formatBaht(pricing.netPreVat)}</p>
        <p>ภาษี</p>
        <p className="num text-right">{formatBaht(pricing.vatAmount)}</p>
        <p className="font-normal">ยอดที่คำนวณได้</p>
        <p className="num text-right font-normal">{formatBaht(pricing.calculatedTotal)}</p>
      </div>
      {warnings.map((warning) => (
        <p key={warning} className="rounded-2xl bg-amber/10 p-3 text-sm text-amber">
          {warning}
        </p>
      ))}
      {message && inferNoticeKind(message) !== "success" ? (
        <PageFeedback message={message} onDismiss={() => setMessage("")} />
      ) : null}
      {layout === "inline" ? (
        <>
          <Button variant="quiet" disabled={saving} onClick={() => void save(false)}>
            {saving ? "กำลังบันทึก…" : "เก็บไว้ในคิว"}
          </Button>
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
        </>
      ) : (
        <Button variant="quiet" disabled={saving} onClick={() => void save(false)}>
          {saving ? "กำลังบันทึก…" : "เก็บไว้ในคิว"}
        </Button>
      )}
    </div>
  );

  const deleteConfirmDialogs = draft ? (
    <>
      <ConfirmDialog
        open={confirmRemoveLineId != null}
        onDismiss={() => setConfirmRemoveLineId(null)}
        title="ลบรายการนี้?"
        confirmLabel="ลบ"
        onConfirm={() => {
          if (confirmRemoveLineId) {
            setDraft({ ...draft, lines: draft.lines.filter((item) => item.rowId !== confirmRemoveLineId) });
          }
          setConfirmRemoveLineId(null);
        }}
      />
      <ConfirmDialog
        open={confirmRemovePaymentId != null}
        onDismiss={() => setConfirmRemovePaymentId(null)}
        title="ลบบัญชีนี้?"
        confirmLabel="ลบ"
        onConfirm={() => {
          if (confirmRemovePaymentId) {
            setDraft({
              ...draft,
              payments: (draft.payments ?? []).filter((item) => item.rowId !== confirmRemovePaymentId),
            });
          }
          setConfirmRemovePaymentId(null);
        }}
      />
    </>
  ) : null;

  if (layout === "page") {
    return (
      <>
        <div className="space-y-4 pb-36">
          {form}
          <div className="fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-20 md:right-6 md:bottom-6 md:left-[var(--shell-content-pl)]">
            <div className="glass mx-auto flex max-w-3xl justify-center rounded-full p-2">
              <IconActionButton
                emphasis
                className="min-w-[5.5rem]"
                disabled={saving || !pricing.canSync || !draft.supplierName.trim()}
                icon={UiIcons.syncSheet}
                label={
                  saving
                    ? "กำลังบันทึก…"
                    : pricing.canSync && draft.supplierName.trim()
                      ? "บันทึกใบ"
                      : "ยังบันทึกใบไม่ได้"
                }
                onClick={() => void save(true)}
              />
            </div>
          </div>
        </div>
        {deleteConfirmDialogs}
        {message && inferNoticeKind(message) === "success" ? (
          <PageFeedback message={message} onDismiss={() => setMessage("")} />
        ) : null}
      </>
    );
  }

  return (
    <>
      {form}
      {deleteConfirmDialogs}
      {message && inferNoticeKind(message) === "success" ? (
        <PageFeedback message={message} onDismiss={() => setMessage("")} />
      ) : null}
    </>
  );
}