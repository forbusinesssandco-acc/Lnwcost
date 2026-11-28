"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { useApp } from "@/components/app-state";
import { pushCompaniesToSheet } from "@/lib/sheets/push-companies";
import { Building2, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { PageFeedback } from "@/components/page-feedback";
import { inferNoticeKind } from "@/lib/notice-kind";
import { BentoTile, Button, Field, PageHeader, SectionHead, TextInput, focusRing } from "@/components/ui";
import {
  deleteCompany,
  emptyCompany,
  ensureCompanies,
  saveCompany,
  type CompanyRecord,
} from "@/lib/companies/store";

const fieldClass =
  "glass-chip min-h-12 w-full rounded-2xl px-3 py-2 text-base text-ink outline-none focus:border-emerald/40 focus:ring-2 focus:ring-emerald/15";

const companyAssetPreviewFrame =
  "company-form-asset-preview flex h-24 w-full items-center justify-center rounded-2xl border border-[var(--line)] bg-white/60 p-2";

function CompanyMark({
  logo,
  preview = false,
  previewClass = "max-h-full max-w-full object-contain",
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
  const mark = !url ? (
    <span className="inline-flex size-11 shrink-0 items-center justify-center text-muted" aria-hidden>
      <LucideGlyph icon={Building2} size={icon} />
    </span>
  ) : (
    // Local blob preview. next/image does not load object URLs.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={preview ? previewClass : `${box} max-h-full max-w-full shrink-0 object-contain`} />
  );
  if (preview) {
    return <div className={companyAssetPreviewFrame}>{mark}</div>;
  }
  return mark;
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
  previewClass = "max-h-full max-w-full object-contain",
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
      <div className="flex flex-col gap-2">
        <span className="text-sm text-ink">{fieldLabel}</span>
        {hint ? <p className="text-xs text-muted">{hint}</p> : null}
        {fileInput}
        <CompanyMark logo={image} preview previewClass={previewClass} />
        <div className="flex flex-wrap items-center gap-2">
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
    );
  }

  return (
    <label className="block">
      <span id={inputId} className="mb-1.5 block text-sm text-ink">
        {fieldLabel}
      </span>
      {hint ? <span className="mb-1.5 block text-xs text-muted">{hint}</span> : null}
      {fileInput}
      <div className={companyAssetPreviewFrame} aria-hidden>
        <LucideGlyph icon={UiIcons.image} size={24} className="text-muted" />
      </div>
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

export function CompanySettings({ bare = false }: { bare?: boolean }) {
  const app = useApp();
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

  const body = (
    <>
      <SectionHead icon={Building2} title="บริษัท" />
      <div className="flex flex-col gap-3">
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
                    <span className="text-sm text-balance text-ink break-words">{company.legalName}</span>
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
      {note && !draft && inferNoticeKind(note) !== "success" ? (
        <PageFeedback message={note} onDismiss={() => setNote("")} className="max-w-xl" />
      ) : null}

      <DismissibleOverlay
        open={draft != null}
        onDismiss={() => {
          if (!saving) {
            setDraft(null);
            setNote("");
          }
        }}
        contentClassName="mx-auto w-full max-w-[min(44rem,calc(100%-0.5rem))]"
      >
        {draft ? (
          <form
            role="dialog"
            aria-modal="true"
            aria-label={fresh ? "บริษัทใหม่" : "แก้ไขบริษัท"}
            className="company-form-shell glass-card flex max-h-[calc(100dvh-1rem)] flex-col overflow-hidden rounded-3xl px-3 pt-4 sm:px-5"
            onSubmit={(event) => {
              event.preventDefault();
              void persist();
            }}
          >
            <header className="shrink-0 space-y-2 border-b border-[var(--line)] pb-3">
              <PageHeader
                title={fresh ? "บริษัทใหม่" : "แก้ไขบริษัท"}
                icon={Building2}
              />
              {draft.isDefault ? (
                <span className="inline-flex min-h-8 items-center rounded-full border border-[var(--line)] bg-[var(--tone-positive-bg)] px-3 text-sm text-ink">
                  ค่าเริ่มต้น
                </span>
              ) : null}
              {note ? <p className="glass-chip rounded-2xl px-3 py-2 text-sm">{note}</p> : null}
            </header>
            <div className="company-form-body po-editor-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-3">
              <section className="company-form-section space-y-2">
                <SectionHead icon={UiIcons.fileSheet} title="ข้อมูลบริษัท" />
                <Field label="ชื่อบริษัท">
                  <TextInput
                    value={draft.legalName}
                    onChange={(event) => patch({ legalName: event.target.value })}
                    required
                  />
                </Field>
                <div className="company-form-short-row grid grid-cols-2 gap-2 sm:gap-3">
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
                    rows={3}
                    value={draft.address}
                    onChange={(event) => patch({ address: event.target.value })}
                  />
                </Field>
              </section>
              <section className="company-form-section mt-4 space-y-2 border-t border-[var(--line)] pt-4">
                <SectionHead icon={UiIcons.suppliers} title="ติดต่อ" />
                <div className="company-form-short-row grid grid-cols-2 gap-2 sm:gap-3">
                  <Field label="โทรศัพท์">
                    <TextInput
                      value={draft.phone}
                      onChange={(event) => patch({ phone: event.target.value })}
                      inputMode="tel"
                    />
                  </Field>
                  <Field label="เลขประจำตัวผู้เสียภาษี">
                    <TextInput
                      value={draft.taxId}
                      onChange={(event) => patch({ taxId: event.target.value })}
                      inputMode="numeric"
                    />
                  </Field>
                  <Field label="อีเมล" htmlFor="company-email">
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
              </section>
              <section className="company-form-section mt-4 space-y-3 border-t border-[var(--line)] pt-4">
                <SectionHead icon={UiIcons.image} title="รูปบนเอกสาร" />
                <div className="company-form-assets grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-start">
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
                    fieldLabel="ลายเซ็น"
                    clearTitle="ลบลายเซ็น?"
                    image={draft.signature}
                    disabled={saving}
                    onPick={(signature) => patch({ signature })}
                    onClear={() => patch({ signature: undefined })}
                    onError={setLogoAlert}
                  />
                </div>
              </section>
              <footer className="company-form-footer mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
                <div className="flex flex-wrap gap-2">
                  {!fresh && !draft.isDefault ? (
                    <Button
                      type="button"
                      variant="quiet"
                      className="min-h-10 rounded-2xl px-3 text-sm"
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
                </div>
                <div className="ms-auto flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
                  {!fresh ? (
                    <Button
                      type="button"
                      variant="danger"
                      className="min-h-10 rounded-2xl px-3 text-sm"
                      disabled={saving}
                      onClick={() => setRemoveId(draft.id)}
                    >
                      <LucideGlyph icon={Trash2} size={16} />
                      ลบ
                    </Button>
                  ) : null}
                  <Button type="submit" variant="primary" className="min-h-10 min-w-[5.5rem] rounded-2xl px-3 text-sm">
                    {saving ? "กำลังบันทึก…" : "บันทึก"}
                  </Button>
                  <Button
                    type="button"
                    variant="cancel"
                    className="min-h-10 min-w-[5.5rem] rounded-2xl px-3 text-sm"
                    disabled={saving}
                    onClick={() => {
                      setDraft(null);
                      setNote("");
                    }}
                  >
                    ปิด
                  </Button>
                </div>
              </footer>
            </div>
          </form>
        ) : null}
      </DismissibleOverlay>

      {note && !draft && inferNoticeKind(note) === "success" ? (
        <PageFeedback message={note} onDismiss={() => setNote("")} />
      ) : null}

      <ConfirmDialog
        open={logoAlert != null}
        onDismiss={() => setLogoAlert(null)}
        title={logoAlert ?? "อัปโหลดโลโก้ไม่ได้"}
        confirmLabel="ตกลง"
        tone="notice"
        noticeKind="error"
      />
      <ConfirmDialog
        open={removeId != null}
        onDismiss={() => setRemoveId(null)}
        title="ลบบริษัทนี้?"
        description="ใบที่ออกไปแล้วใน Drive ยังอยู่"
        confirmLabel="ลบ"
        onConfirm={() => void remove()}
      />
    </>
  );

  if (bare) {
    return (
      <BentoTile span="bento-span-6" className="settings-company-panel home-workspace-panel overflow-visible">
        {body}
      </BentoTile>
    );
  }

  return (
    <BentoTile span="bento-span-6" className="space-y-4 overflow-visible">
      <h2 className="font-normal">บริษัท</h2>
      {body}
    </BentoTile>
  );
}
