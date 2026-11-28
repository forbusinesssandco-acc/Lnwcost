"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { useApp } from "@/components/app-state";
import { pushCompaniesToSheet } from "@/lib/sheets/push-companies";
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

function CompanyMark({
  logo,
  preview = false,
  previewClass = "h-20 w-auto max-w-[11rem]",
}: {
  logo?: Blob;
  preview?: boolean;
  previewClass?: string;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!logo) {
      setUrl("");
      return;
    }
    const next = URL.createObjectURL(logo);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [logo]);
  const box = preview ? previewClass : "size-11";
  const icon = preview ? 24 : 22;
  if (!url) {
    return (
      <span className={`inline-flex ${box} shrink-0 items-center justify-center text-muted`} aria-hidden>
        <LucideGlyph icon={Building2} size={icon} />
      </span>
    );
  }
  return (
    // Local blob preview. next/image does not load object URLs.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={`${box} max-h-full max-w-full shrink-0 object-contain`} />
  );
}

async function toPng(file: File): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) {
      bitmap.close();
      return null;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  } catch {
    return null;
  }
}

function CompanyImageUpload({
  fieldLabel,
  clearTitle,
  hint,
  previewClass = "h-20 w-auto max-w-[11rem]",
  image,
  disabled,
  onPick,
  onClear,
  onError,
}: {
  fieldLabel: string;
  clearTitle: string;
  hint?: string;
  previewClass?: string;
  image?: Blob;
  disabled?: boolean;
  onPick: (blob: Blob) => void;
  onClear: () => void;
  onError: (message: string) => void;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 2_000_000) {
      onError(`${fieldLabel}ใหญ่เกิน 2 MB`);
      return;
    }
    void toPng(file).then((blob) => {
      if (!blob) {
        onError("อ่านไฟล์รูปไม่ได้");
        return;
      }
      onPick(blob);
    });
  }

  const fileInput = (
    <input
      ref={inputRef}
      id={`${inputId}-file`}
      type="file"
      accept="image/png,image/jpeg,image/webp"
      className="sr-only"
      disabled={disabled}
      aria-labelledby={inputId}
      onChange={onFileChange}
    />
  );

  if (image) {
    return (
      <div className="flex flex-col gap-1.5">
        {hint ? <p className="text-xs text-muted">{hint}</p> : null}
        <div className="flex flex-wrap items-end gap-3">
        {fileInput}
        <CompanyMark logo={image} preview previewClass={previewClass} />
        <div className="flex translate-y-3 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="quiet"
            className="min-h-11"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            <LucideGlyph icon={UiIcons.image} size={18} />
            เลือกไฟล์
          </Button>
          <Button
            type="button"
            variant="danger"
            className="min-h-11"
            disabled={disabled}
            onClick={() => setConfirmClear(true)}
          >
            <LucideGlyph icon={Trash2} size={16} />
            ลบรูป
          </Button>
        </div>
        <ConfirmDialog
          open={confirmClear}
          onDismiss={() => setConfirmClear(false)}
          title={clearTitle}
          confirmLabel="ลบ"
          onConfirm={() => {
            setConfirmClear(false);
            onClear();
          }}
        />
        </div>
      </div>
    );
  }

  return (
    <label className="block">
      <span id={inputId} className="mb-1.5 block text-sm text-ink">
        {fieldLabel}
      </span>
      {hint ? <span className="mb-1.5 block text-xs text-muted">{hint}</span> : null}
      {fileInput}
      <Button
        type="button"
        variant="quiet"
        className="min-h-11"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        <LucideGlyph icon={UiIcons.image} size={18} />
        เลือกไฟล์
      </Button>
    </label>
  );
}

export function CompanySettings() {
  const app = useApp();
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
  const [logoAlert, setLogoAlert] = useState<string | null>(null);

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
      if (app.signedIn && app.spreadsheetId) {
        void pushCompaniesToSheet(app.spreadsheetId, [next]);
      }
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
          className={`settings-add-company settings-company-row spring flex min-h-12 w-full max-w-[20rem] items-center gap-2.5 rounded-2xl px-4 text-sm text-ink touch-manipulation sm:w-auto ${focusRing}`}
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
      <ul className="flex flex-col gap-2.5">
        {companies.map((company) => (
          <li key={company.id}>
            <button
              type="button"
              className={`settings-company-row min-h-12 w-full rounded-2xl px-4 py-2.5 text-start touch-manipulation ${focusRing}`}
              onClick={() => {
                setDraft(company);
                setFresh(false);
                setNote("");
              }}
            >
              <span className="flex w-full min-w-0 items-center gap-3">
                <CompanyMark logo={company.logo} />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-sm text-ink">{company.legalName}</span>
                    {company.isDefault ? (
                      <span className="shrink-0 rounded-full bg-[var(--tone-positive-bg)] px-2 py-0.5 text-[0.6875rem] leading-none text-[var(--ok)]">
                        ค่าเริ่มต้น
                      </span>
                    ) : null}
                  </span>
                  {company.branch ? (
                    <span className="mt-0.5 block truncate text-xs text-muted">{company.branch}</span>
                  ) : null}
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
        contentClassName="mx-auto w-full max-w-[min(34rem,calc(100%-0.5rem))]"
      >
        {draft ? (
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby={formTitleId}
            className="glass-card max-h-[calc(100vh-1.5rem)] space-y-2 overflow-y-auto rounded-3xl p-4"
            onSubmit={(event) => {
              event.preventDefault();
              void persist();
            }}
          >
            <h2 id={formTitleId} className="font-normal">
              {fresh ? "บริษัทใหม่" : "แก้บริษัท"}
            </h2>
            <label className="block">
              <span className="mb-1.5 flex flex-wrap items-center gap-2 text-sm text-ink">
                ชื่อบริษัท
                {draft.isDefault && !fresh ? (
                  <span className="rounded-full bg-[var(--tone-positive-bg)] px-2 py-0.5 text-[0.6875rem] leading-none text-[var(--ok)]">
                    ค่าเริ่มต้น
                  </span>
                ) : null}
              </span>
              <TextInput value={draft.legalName} onChange={(event) => patch({ legalName: event.target.value })} required />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <Field label="สาขา">
                <TextInput value={draft.branch} onChange={(event) => patch({ branch: event.target.value })} />
              </Field>
              <Field label="ชื่อผู้สั่งซื้อ">
                <TextInput value={draft.buyerName} onChange={(event) => patch({ buyerName: event.target.value })} />
              </Field>
            </div>
            <Field label="ที่อยู่">
              <textarea
                className={fieldClass}
                rows={2}
                value={draft.address}
                onChange={(event) => patch({ address: event.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="โทร">
                <TextInput value={draft.phone} onChange={(event) => patch({ phone: event.target.value })} inputMode="tel" />
              </Field>
              <Field label="เลขประจำตัวผู้เสียภาษี">
                <TextInput value={draft.taxId} onChange={(event) => patch({ taxId: event.target.value })} inputMode="numeric" />
              </Field>
              <Field label="อีเมลบริษัท" htmlFor="company-email">
                <TextInput
                  id="company-email"
                  name="organization_email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={draft.email}
                  onChange={(event) => patch({ email: event.target.value.replace(/[\r\n]+/g, " ").trimStart() })}
                />
              </Field>
              <Field label="เงื่อนไขชำระเริ่มต้น">
                <TextInput
                  value={draft.paymentTerms}
                  onChange={(event) => patch({ paymentTerms: event.target.value })}
                />
              </Field>
            </div>
            <p className="text-xs text-muted">อีเมลบริษัทแสดงบนหัวใบสั่งซื้อและใบเสนอราคา</p>
            <CompanyImageUpload
              fieldLabel="โลโก้"
              clearTitle="ลบโลโก้?"
              image={draft.logo}
              disabled={saving}
              onPick={(logo) => patch({ logo })}
              onClear={() => patch({ logo: undefined })}
              onError={setLogoAlert}
            />
            <CompanyImageUpload
              fieldLabel="ลายเซ็นผู้สั่งซื้อ"
              clearTitle="ลบลายเซ็น?"
              hint="ใช้บนใบสั่งซื้อ ช่องผู้สั่งซื้อ (เหนือเส้น ไม่ทับชื่อ)"
              previewClass="h-14 w-auto max-w-[14rem]"
              image={draft.signature}
              disabled={saving}
              onPick={(signature) => patch({ signature })}
              onClear={() => patch({ signature: undefined })}
              onError={setLogoAlert}
            />
            {note && draft ? <p className="text-sm text-muted">{note}</p> : null}
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)]/80 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                {!fresh && !draft.isDefault ? (
                  <Button
                    type="button"
                    variant="quiet"
                    className="min-h-11"
                    disabled={saving}
                    onClick={() => {
                      const next = { ...draft, isDefault: true, updatedAt: new Date().toISOString() };
                      setDraft(next);
                      void saveCompany(next).then(async () => {
                        if (app.signedIn && app.spreadsheetId) {
                          await pushCompaniesToSheet(app.spreadsheetId, [next]);
                        }
                        setCompanies(await ensureCompanies());
                      });
                    }}
                  >
                    ตั้งเป็นค่าเริ่มต้น
                  </Button>
                ) : null}
                {!fresh ? (
                  <Button
                    type="button"
                    variant="danger"
                    className="min-h-11"
                    disabled={saving}
                    onClick={() => setRemoveId(draft.id)}
                  >
                    <LucideGlyph icon={Trash2} size={16} />
                    ลบบริษัท
                  </Button>
                ) : null}
              </div>
              <div className="ml-auto flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="cancel"
                  className="min-h-11"
                  disabled={saving}
                  onClick={() => {
                    setDraft(null);
                    setNote("");
                  }}
                >
                  ปิด
                </Button>
                <Button type="submit" variant="primary" className="min-h-11" disabled={saving}>
                  {saving ? "กำลังบันทึก…" : "บันทึก"}
                </Button>
              </div>
            </footer>
          </form>
        ) : null}
      </DismissibleOverlay>

      <ConfirmDialog
        open={logoAlert != null}
        onDismiss={() => setLogoAlert(null)}
        title={logoAlert ?? "อัปโหลดโลโก้ไม่ได้"}
        confirmLabel="ตกลง"
        tone="notice"
      />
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
