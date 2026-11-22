"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/app-state";
import { PriceTicket } from "@/components/price-ticket";
import { UiIcons } from "@/components/icons";
import { Button, Field, IconActionButton, TextInput } from "@/components/ui";
import { draftToPricing, newLine } from "@/lib/draft";
import { getQueueItem, putQueueItem } from "@/lib/offline/db";
import { priceBill } from "@/lib/pricing-engine";
import type { DraftDocument, DraftLine, VatMode } from "@/types/procurement";
import { formatBaht } from "@/utils/format";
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
  const [draft, setDraft] = useState<DraftDocument | null>(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const pricing = useMemo(() => (draft ? priceBill(draftToPricing(draft)) : null), [draft]);

  useEffect(() => {
    if (!queueId) return;
    void getQueueItem(queueId).then((item) => {
      setDraft(item?.draft ?? null);
      if (item?.error) setMessage(item.error);
    });
  }, [queueId]);

  function patchLine(rowId: string, patch: Partial<DraftLine>) {
    setDraft((current) =>
      current
        ? { ...current, lines: current.lines.map((line) => (line.rowId === rowId ? { ...line, ...patch } : line)) }
        : current,
    );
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
        draft,
        updatedAt: new Date().toISOString(),
      };
      if (!pricing.canSync || !draft.supplierName.trim()) {
        await putQueueItem({ ...base, status: "queued", error: undefined });
        setMessage(!draft.supplierName.trim() ? "ใส่ชื่อซัพพลายเออร์ก่อนซิงก์" : issueMessages(pricing)[0] ?? "ยังซิงก์ไม่ได้");
        return;
      }
      if (!syncNow || !app.online || !app.signedIn || !app.spreadsheetId) {
        await putQueueItem({ ...base, status: "queued" });
        setMessage(app.online ? "อัปโหลดในคิวแล้ว เชื่อมชีตก่อนจึงจะเขียนขึ้น Google Sheet" : "อัปโหลดในเครื่องแล้ว จะซิงก์เมื่อออนไลน์");
        return;
      }
      const response = await fetch("/api/sheets/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spreadsheetId: app.spreadsheetId, draft }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      await putQueueItem({
        ...base,
        status: response.ok ? "synced" : "failed",
        blob: response.ok ? undefined : existing?.blob,
        error: data.error,
      });
      setMessage(response.ok ? "เขียนลงชีตแล้ว — เทียบราคาด้านล่างอัปเดตแล้ว" : data.error ?? "ซิงก์ไม่สำเร็จ");
      await app.refreshQueue();
      if (response.ok) onSynced?.();
    } finally {
      setSaving(false);
    }
  }

  if (!draft || !pricing) {
    return <p className="text-sm text-muted">{queueId ? "กำลังเปิดเอกสาร…" : "เลือกเอกสารจากคิวหรืออัปโหลดใหม่"}</p>;
  }

  const warnings = issueMessages(pricing);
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
        <h2 className="font-normal">ตรวจยอดและใบเสนอราคา</h2>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.docType === "quote"}
            onChange={(event) => setDraft({ ...draft, docType: event.target.checked ? "quote" : "bill" })}
          />
          เป็นใบเสนอราคา
        </label>
      </div>
      <Field label="ซัพพลายเออร์">
        <TextInput value={draft.supplierName} onChange={(event) => setDraft({ ...draft, supplierName: event.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="เลขที่เอกสาร">
          <TextInput value={draft.docNumber} onChange={(event) => setDraft({ ...draft, docNumber: event.target.value })} />
        </Field>
        <Field label="วันที่">
          <TextInput type="date" value={draft.docDate} onChange={(event) => setDraft({ ...draft, docDate: event.target.value })} />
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
            <label key={value} className="glass-chip spring flex min-h-12 items-center gap-2 rounded-2xl px-3">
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
      {draft.lines.map((line) => {
        const priced = pricing.lines.find((item) => item.rowId === line.rowId);
        return (
          <article key={line.rowId} className="glass-chip space-y-3 rounded-3xl p-3">
            <Field label="รายการ">
              <TextInput value={line.name} onChange={(event) => patchLine(line.rowId, { name: event.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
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
              รายการนี้เป็นของแถม
            </label>
            {priced ? <PriceTicket price={priced.effectiveUnitPrice} unit={priced.standardUnit} tone="plain" /> : null}
            <button type="button" className="min-h-11 text-sm text-amber" onClick={() => setDraft({ ...draft, lines: draft.lines.filter((item) => item.rowId !== line.rowId) })}>
              ลบรายการ
            </button>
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
      {message ? <p className="text-sm">{message}</p> : null}
      {layout === "inline" ? (
        <>
          <Button variant="quiet" disabled={saving} onClick={() => void save(false)}>
            เก็บไว้ในคิว
          </Button>
          <Button
            className="w-full"
            disabled={saving || !pricing.canSync || !draft.supplierName.trim()}
            onClick={() => void save(true)}
          >
            {pricing.canSync && draft.supplierName.trim() ? "ซิงก์ขึ้นชีต" : "ยังซิงก์ไม่ได้"}
          </Button>
        </>
      ) : (
        <Button variant="quiet" disabled={saving} onClick={() => void save(false)}>
          เก็บไว้ในคิว
        </Button>
      )}
    </div>
  );

  if (layout === "page") {
    return (
      <div className="space-y-4 pb-36">
        {form}
        <div className="fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-20 md:right-6 md:bottom-6 md:left-[18.5rem]">
          <div className="glass mx-auto flex max-w-3xl justify-center rounded-full p-2">
            <IconActionButton
              emphasis
              className="min-w-[5.5rem]"
              disabled={saving || !pricing.canSync || !draft.supplierName.trim()}
              icon={UiIcons.syncSheet}
              label={pricing.canSync && draft.supplierName.trim() ? "ซิงก์ชีต" : "ยังซิงก์ไม่ได้"}
              onClick={() => void save(true)}
            />
          </div>
        </div>
      </div>
    );
  }

  return form;
}