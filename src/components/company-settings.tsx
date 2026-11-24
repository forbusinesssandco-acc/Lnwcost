"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Building2, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { BentoTile, Button, Field, TextInput, focusRing } from "@/components/ui";
import {
  deleteCompany,
  emptyCompany,
  ensureCompanies,
  saveCompany,
  type CompanyRecord,
} from "@/lib/companies/store";

const fieldClass =
  "glass-chip min-h-12 w-full rounded-2xl px-3 py-2 text-base text-ink outline-none focus:border-emerald/40 focus:ring-2 focus:ring-emerald/15";

function CompanyMark({ logo }: { logo?: Blob }) {
  const url = useMemo(() => (logo ? URL.createObjectURL(logo) : ""), [logo]);
  useEffect(() => {
    if (!url) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);
  if (!url) {
    return (
      <span className="inline-flex size-11 shrink-0 items-center justify-center text-muted" aria-hidden>
        <LucideGlyph icon={Building2} size={22} />
      </span>
    );
  }
  return (
    // Local blob preview. next/image does not load object URLs.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="h-11 w-11 max-h-11 max-w-11 shrink-0 object-contain" />
  );
}

async function toPng(file: File): Promise<Blob> {
  if (file.type === "image/png") return file;
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  bitmap.close();
  return blob ?? file;
}

export function CompanySettings() {
  const formTitleId = useId();
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [draft, setDraft] = useState<CompanyRecord | null>(null);
  const [fresh, setFresh] = useState(false);
  const [note, setNote] = useState("");
  const [needCompany, setNeedCompany] = useState(
    () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("company") === "required",
  );
  const [saving, setSaving] = useState(false);
  const [removeId, setRemoveId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void ensureCompanies().then((rows) => {
      if (!cancelled) setCompanies(rows);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!needCompany || companies.length > 0 || draft) return;
    const next = emptyCompany();
    next.isDefault = true;
    setDraft(next);
    setFresh(true);
  }, [companies.length, draft, needCompany]);

  function patch(partial: Partial<CompanyRecord>) {
    setDraft((current) => (current ? { ...current, ...partial } : current));
  }

  async function persist() {
    if (!draft || saving) return;
    const legalName = draft.legalName.trim();
    if (!legalName) {
      setNote("ใส่ชื่อบริษัท");
      return;
    }
    setSaving(true);
    try {
      const next: CompanyRecord = {
        ...draft,
        legalName,
        branch: draft.branch.trim(),
        address: draft.address.trim(),
        phone: draft.phone.trim(),
        taxId: draft.taxId.trim(),
        email: draft.email.trim(),
        paymentTerms: draft.paymentTerms.trim(),
        buyerName: draft.buyerName.trim(),
        isDefault: draft.isDefault || companies.length === 0 || (fresh && companies.length === 0),
        updatedAt: new Date().toISOString(),
      };
      if (companies.length === 0) next.isDefault = true;
      await saveCompany(next);
      const rows = await ensureCompanies();
      setCompanies(rows);
      setDraft(null);
      setFresh(false);
      setNeedCompany(false);
      setNote("บันทึกบริษัทแล้ว");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!removeId) return;
    await deleteCompany(removeId);
    const rows = await ensureCompanies();
    setCompanies(rows);
    setDraft((current) => (current?.id === removeId ? null : current));
    setRemoveId(null);
    setNote("ลบบริษัทแล้ว");
  }

  return (
    <BentoTile span="bento-span-6" className="space-y-4 overflow-visible">
      <div className="flex flex-col gap-3">
        <h2 className="font-normal">บริษัท</h2>
        <button
          type="button"
          className={`settings-add-company glass-btn glass-btn-emphasis spring -ml-3 flex min-h-12 w-full max-w-[15rem] items-center gap-2.5 rounded-2xl border border-transparent bg-transparent px-3 text-sm text-ink touch-manipulation sm:w-auto ${focusRing}`}
          onClick={() => {
            const next = emptyCompany();
            next.isDefault = companies.length === 0;
            setDraft(next);
            setFresh(true);
            setNote("");
          }}
        >
          <LucideGlyph icon={UiIcons.plus} size={20} className="text-[var(--emerald-ink)]" />
          <span>เพิ่มบริษัท</span>
        </button>
      </div>
      {needCompany ? <p className="text-sm text-ink">เพิ่มบริษัทก่อนออกใบสั่งซื้อ</p> : null}
      {companies.length === 0 ? <p className="text-sm text-muted">ยังไม่มีบริษัท</p> : null}
      <ul className="flex flex-col gap-2">
        {companies.map((company) => (
          <li key={company.id}>
            <button
              type="button"
              className={`settings-company-row min-h-11 w-full rounded-2xl border border-transparent bg-transparent px-3 text-start touch-manipulation ${focusRing}`}
              onClick={() => {
                setDraft(company);
                setFresh(false);
                setNote("");
              }}
            >
              <span className="flex w-full min-w-0 items-center gap-4">
                <CompanyMark logo={company.logo} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink">{company.legalName}</span>
                  <span className="block truncate text-xs text-muted">
                    {company.isDefault ? "ค่าเริ่มต้น" : company.branch || "สาขา"}
                  </span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {note && !draft ? <p className="text-sm text-muted">{note}</p> : null}

      <DismissibleOverlay
        open={draft != null}
        onDismiss={() => {
          if (!saving) {
            setDraft(null);
            setNote("");
          }
        }}
        contentClassName="mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]"
      >
        {draft ? (
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby={formTitleId}
            className="glass-card max-h-[calc(100vh-1.5rem)] space-y-3 overflow-y-auto rounded-3xl p-4 sm:p-5"
            onSubmit={(event) => {
              event.preventDefault();
              void persist();
            }}
          >
            <h2 id={formTitleId} className="font-normal">
              {fresh ? "บริษัทใหม่" : "แก้บริษัท"}
            </h2>
            <Field label="ชื่อบริษัท">
              <TextInput value={draft.legalName} onChange={(event) => patch({ legalName: event.target.value })} required />
            </Field>
            <Field label="สาขา">
              <TextInput value={draft.branch} onChange={(event) => patch({ branch: event.target.value })} />
            </Field>
            <Field label="ที่อยู่">
              <textarea
                className={fieldClass}
                rows={3}
                value={draft.address}
                onChange={(event) => patch({ address: event.target.value })}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="โทร">
                <TextInput value={draft.phone} onChange={(event) => patch({ phone: event.target.value })} inputMode="tel" />
              </Field>
              <Field label="เลขประจำตัวผู้เสียภาษี">
                <TextInput value={draft.taxId} onChange={(event) => patch({ taxId: event.target.value })} inputMode="numeric" />
              </Field>
              <Field label="อีเมล">
                <TextInput type="email" value={draft.email} onChange={(event) => patch({ email: event.target.value })} />
              </Field>
              <Field label="เงื่อนไขชำระเริ่มต้น">
                <TextInput
                  value={draft.paymentTerms}
                  onChange={(event) => patch({ paymentTerms: event.target.value })}
                />
              </Field>
            </div>
            <Field label="ชื่อผู้สั่งซื้อ">
              <TextInput value={draft.buyerName} onChange={(event) => patch({ buyerName: event.target.value })} />
            </Field>
            <Field label="โลโก้">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="block min-h-11 w-full text-sm text-ink"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  if (file.size > 2_000_000) {
                    setNote("โลโก้ใหญ่เกิน 2 MB");
                    return;
                  }
                  void toPng(file).then((logo) => patch({ logo }));
                }}
              />
            </Field>
            {draft.logo ? <CompanyMark logo={draft.logo} /> : null}
            {note && draft ? <p className="text-sm text-muted">{note}</p> : null}
            <div className="flex flex-col gap-2 border-t border-[var(--line)]/80 pt-3 sm:flex-row sm:flex-wrap">
              <Button type="submit" variant="primary" className="min-h-11 sm:flex-1" disabled={saving}>
                {saving ? "กำลังบันทึก…" : "บันทึก"}
              </Button>
              <Button
                type="button"
                variant="cancel"
                className="min-h-11 sm:flex-1"
                disabled={saving}
                onClick={() => {
                  setDraft(null);
                  setNote("");
                }}
              >
                ปิด
              </Button>
              {!fresh && !draft.isDefault ? (
                <Button
                  type="button"
                  variant="quiet"
                  className="min-h-11 sm:w-full"
                  disabled={saving}
                  onClick={() => {
                    const next = { ...draft, isDefault: true, updatedAt: new Date().toISOString() };
                    setDraft(next);
                    void saveCompany(next).then(() => ensureCompanies().then(setCompanies));
                  }}
                >
                  ตั้งเป็นค่าเริ่มต้น
                </Button>
              ) : null}
              {!fresh ? (
                <Button
                  type="button"
                  variant="quiet"
                  className="min-h-11 sm:w-full"
                  disabled={saving}
                  onClick={() => setRemoveId(draft.id)}
                >
                  <LucideGlyph icon={Trash2} size={16} />
                  ลบ
                </Button>
              ) : null}
            </div>
            {draft.isDefault && !fresh ? <p className="text-xs text-muted">บริษัทนี้เป็นค่าเริ่มต้น</p> : null}
          </form>
        ) : null}
      </DismissibleOverlay>

      <ConfirmDialog
        open={removeId != null}
        onDismiss={() => setRemoveId(null)}
        title="ลบบริษัทนี้?"
        description="ใบที่ออกไปแล้วใน Drive ยังอยู่"
        confirmLabel="ลบ"
        onConfirm={() => void remove()}
      />
    </BentoTile>
  );
}
