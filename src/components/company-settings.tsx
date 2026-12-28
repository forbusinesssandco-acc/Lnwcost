"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type Dispatch, type SetStateAction } from "react";
import { AppDialogShell } from "@/components/app-dialog-shell";
import {
  COMPANY_FORM_ASSETS_HINT,
  COMPANY_FORM_BUYER_NAME_HINT,
  COMPANY_FORM_PAYMENT_HINT,
  COMPANY_FORM_PQT_DEFAULTS_HINT,
} from "@/lib/companies/company-form-scope";
import {
  companyDraftHasChanges,
  diffCompanyDraft,
  snapshotFromCompany,
  type CompanyFieldChange,
} from "@/lib/companies/company-draft-diff";
import { useApp } from "@/components/app-state";
import { activeCompanyAccount } from "@/lib/companies/account-db";
import { pushCompaniesToSheet } from "@/lib/sheets/push-companies";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { PageFeedback } from "@/components/page-feedback";
import { COMPANY_SAVED_SHEET_PUSH_FAILED } from "@/lib/notice-copy";
import { inferNoticeKind } from "@/lib/notice-kind";
import {
  BentoTile,
  Button,
  Field,
  FieldInlineError,
  OverlayCloseIconButton,
  PageHeader,
  SectionHead,
  TextInput,
  focusRing,
} from "@/components/ui";
import { useFieldInlineError } from "@/hooks/use-field-inline-error";
import {
  validateCompanyEmail,
  validateCompanyLegalName,
  validateCompanyPhone,
  validateCompanyTaxId,
} from "@/lib/companies/company-profile-field-validation";
import { isUsableImageBlob } from "@/lib/companies/blob-data-url";
import { formatThaiPhone } from "@/lib/format/thai-phone";
import { formatThaiTaxId } from "@/lib/format/thai-tax-id";
import {
  storedPromptPayId,
  storedThaiPhone,
  storedThaiTaxId,
} from "@/lib/format/stored-identifiers";
import { formatPromptPayDisplay } from "@/lib/parties/format-identifiers";
import { ThaiBankAccountNumberInput } from "@/components/thai-bank-account-field";
import { ThaiBankPicker } from "@/components/thai-bank-picker";
import { matchThaiBank } from "@/constants/thai-banks";
import {
  formatThaiBankAccountDigits,
  stripThaiBankAccountDigits,
  thaiBankAccountFormatKind,
  validateThaiBankAccountDigits,
} from "@/lib/format/thai-bank-account";
import {
  deleteCompany,
  emptyCompany,
  forgetDeletedCompany,
  listCompanies,
  saveCompany,
  type CompanyRecord,
} from "@/lib/companies/store";
import { validateCompanyDocNumberRules, withDefaultDocNumberRules } from "@/lib/po/doc-number-rules";
import { CompanyAddressFields } from "@/components/company-address-fields";

const companyTextInputClass = "company-form-text-input !min-h-0 rounded-xl py-0 text-sm";

const companyAssetPreviewFrame =
  "company-form-asset-preview flex h-28 w-[7.5rem] shrink-0 items-center justify-center rounded-2xl border border-[var(--line)] bg-white/60 p-2";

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
    if (!isUsableImageBlob(logo)) {
      queueMicrotask(() => { setUrl(""); });
      return;
    }
    let next = "";
    try {
      next = URL.createObjectURL(logo);
    } catch {
      queueMicrotask(() => { setUrl(""); });
      return;
    }
    queueMicrotask(() => setUrl(next));
    return () => URL.revokeObjectURL(next);
  }, [logo]);
  const box = preview ? previewClass : "size-11";
  const icon = preview ? 24 : 22;
  const mark = !url ? (
    <span className="inline-flex size-11 shrink-0 items-center justify-center text-muted" aria-hidden>
      <LucideGlyph icon={UiIcons.building} size={icon} />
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
  image?: Blob | null;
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

  const hasImage = isUsableImageBlob(image);

  return (
    <div className="flex flex-col gap-2">
      <span id={inputId} className="text-sm text-ink">
        {fieldLabel}
      </span>
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
      {fileInput}
      <div className="company-form-asset-body flex items-center gap-2">
        {hasImage ? (
          <CompanyMark logo={image} preview previewClass={previewClass} />
        ) : (
          <div className={companyAssetPreviewFrame} aria-hidden>
            <LucideGlyph icon={UiIcons.image} size={24} className="text-muted" />
          </div>
        )}
        <div className="flex min-w-0 flex-col items-stretch gap-0">
          <Button
            type="button"
            variant="quiet"
            className="min-h-11 shrink-0 px-3 text-xs whitespace-nowrap"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            <LucideGlyph icon={UiIcons.attachFile} size={16} />
            เลือกไฟล์
          </Button>
          <Button
            type="button"
            variant="danger"
            className="min-h-11 shrink-0 px-3 text-xs whitespace-nowrap"
            disabled={disabled || !hasImage}
            onClick={() => setConfirmClear(true)}
          >
            <DeleteTrashGlyph size={14} />
            ลบรูป
          </Button>
        </div>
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

export function CompanySettings({
  bare = false,
  companies,
  setCompanies,
}: {
  bare?: boolean;
  companies: CompanyRecord[];
  setCompanies: Dispatch<SetStateAction<CompanyRecord[]>>;
}) {
  const app = useApp();
  const [draft, setDraft] = useState<CompanyRecord | null>(null);
  const [fresh, setFresh] = useState(false);
  const [note, setNote] = useState("");
  const [needCompany, setNeedCompany] = useState(
    () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("company") === "required",
  );
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [bankAccountError, setBankAccountError] = useState<string | null>(null);
  const [legalNameError, setLegalNameError] = useState<string | null>(null);
  const [taxIdError, setTaxIdError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const legalNameA11y = useFieldInlineError();
  const taxIdA11y = useFieldInlineError();
  const emailA11y = useFieldInlineError();
  const phoneA11y = useFieldInlineError();
  const [unsavedOpen, setUnsavedOpen] = useState(false);
  const [unsavedChanges, setUnsavedChanges] = useState<CompanyFieldChange[]>([]);
  const draftBaselineRef = useRef<ReturnType<typeof snapshotFromCompany> | null>(null);

  useEffect(() => {
    if (!needCompany || companies.length > 0 || draft) return;
    const next = emptyCompany();
    next.isDefault = true;
    openCompanyDraft(next, true);
  }, [companies.length, draft, needCompany]);

  function openCompanyDraft(next: CompanyRecord, asFresh: boolean) {
    const bank = matchThaiBank(next.bankName);
    const accountDigits = stripThaiBankAccountDigits(next.bankAccountNumber);
    const hydrated = {
      ...next,
      phone: formatThaiPhone(next.phone),
      taxId: formatThaiTaxId(next.taxId),
      promptPayId: formatPromptPayDisplay(next.promptPayId),
      bankAccountNumber: accountDigits
        ? formatThaiBankAccountDigits(accountDigits, thaiBankAccountFormatKind(bank?.code))
        : "",
      docNumberRules: withDefaultDocNumberRules(next.docNumberRules),
    };
    draftBaselineRef.current = snapshotFromCompany(hydrated);
    setDraft(hydrated);
    setFresh(asFresh);
    setNote("");
    setUnsavedOpen(false);
    setUnsavedChanges([]);
    setBankAccountError(null);
    setLegalNameError(null);
    setTaxIdError(null);
    setEmailError(null);
    setPhoneError(null);
    setUploadError(null);
  }

  function closeCompanyDraft() {
    setDraft(null);
    setFresh(false);
    setNote("");
    setUnsavedOpen(false);
    setUnsavedChanges([]);
    draftBaselineRef.current = null;
    setBankAccountError(null);
    setLegalNameError(null);
    setTaxIdError(null);
    setEmailError(null);
    setPhoneError(null);
    setUploadError(null);
  }

  function patchBankName(bankName: string) {
    setDraft((current) => {
      if (!current) return current;
      const bank = matchThaiBank(bankName);
      const kind = thaiBankAccountFormatKind(bank?.code);
      const digits = stripThaiBankAccountDigits(current.bankAccountNumber);
      return {
        ...current,
        bankName,
        bankAccountNumber: digits ? formatThaiBankAccountDigits(digits, kind) : "",
      };
    });
    setBankAccountError(null);
  }

  function requestCloseCompanyDraft() {
    if (!draft || saving) return;
    const baseline = draftBaselineRef.current;
    if (!baseline || !companyDraftHasChanges(draft, baseline, "form")) {
      closeCompanyDraft();
      return;
    }
    setUnsavedChanges(diffCompanyDraft(baseline, snapshotFromCompany(draft), "form"));
    setUnsavedOpen(true);
  }

  function patch(partial: Partial<CompanyRecord>) {
    setDraft((current) => (current ? { ...current, ...partial } : current));
  }

  async function persist() {
    if (!draft || saving) return;
    const accountId = app.accountId;
    if (!accountId || activeCompanyAccount() !== accountId) return;
    const legalName = draft.legalName.trim();
    const lnErr = validateCompanyLegalName(draft.legalName);
    const taxErr = validateCompanyTaxId(draft.taxId);
    const emErr = validateCompanyEmail(draft.email);
    const phErr = validateCompanyPhone(draft.phone);
    setLegalNameError(lnErr);
    setTaxIdError(taxErr);
    setEmailError(emErr);
    setPhoneError(phErr);
    const docNumberRules = withDefaultDocNumberRules(draft.docNumberRules);
    const rulesErr = validateCompanyDocNumberRules(docNumberRules);
    if (rulesErr) {
      setNote(rulesErr);
      return;
    }
    const matchedBank = matchThaiBank(draft.bankName);
    const accountKind = thaiBankAccountFormatKind(matchedBank?.code);
    const accountDigits = stripThaiBankAccountDigits(draft.bankAccountNumber);
    let accountErr: string | null = null;
    if (accountDigits) {
      accountErr = validateThaiBankAccountDigits(accountDigits, accountKind);
      setBankAccountError(accountErr);
    } else {
      setBankAccountError(null);
    }
    if (lnErr || taxErr || emErr || phErr || accountErr) return;
    if (!legalName) return;
    setSaving(true);
    try {
      const next: CompanyRecord = {
        ...draft,
        legalName,
        branch: draft.branch.trim(),
        branchCode: draft.branchCode.trim(),
        address: draft.address.trim(),
        phone: storedThaiPhone(draft.phone),
        taxId: storedThaiTaxId(draft.taxId),
        email: draft.email.trim(),
        paymentTerms: draft.paymentTerms.trim(),
        buyerName: draft.buyerName.trim(),
        bankName: draft.bankName.trim(),
        bankAccountNumber: accountDigits,
        bankAccountName: draft.bankAccountName.trim(),
        promptPayId: storedPromptPayId(draft.promptPayId),
        promptPayQr: draft.promptPayQr,
        logo: draft.logo,
        signature: draft.signature,
        quoteValidityText: draft.quoteValidityText.trim(),
        quoteDepositTerms: draft.quoteDepositTerms.trim(),
        quoteWorkScope: draft.quoteWorkScope.trim(),
        docNumberRules,
        isDefault: draft.isDefault || companies.length === 0 || (fresh && companies.length === 0),
        updatedAt: new Date().toISOString(),
      };
      if (companies.length === 0) next.isDefault = true;
      await saveCompany(next, accountId);
      if (activeCompanyAccount() !== accountId) return;
      draftBaselineRef.current = snapshotFromCompany(next);
      let rows: CompanyRecord[];
      if (app.signedIn && app.spreadsheetId) {
        const pushed = await pushCompaniesToSheet(app.spreadsheetId, [next]);
        if (activeCompanyAccount() !== accountId) return;
        // ใช้ IndexedDB หลังบันทึก — อย่า pull ชีดทันทีเพื่อกันทับด้วยแคช/แถวเก่า
        rows = await listCompanies(accountId);
        setNote(pushed ? "บันทึกบริษัทแล้ว" : COMPANY_SAVED_SHEET_PUSH_FAILED);
      } else {
        rows = await listCompanies(accountId);
        setNote("บันทึกบริษัทแล้ว");
      }
      if (activeCompanyAccount() !== accountId) return;
      setCompanies(rows);
      closeCompanyDraft();
      setNeedCompany(false);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!removeId || removing) return;
    const accountId = app.accountId;
    if (!accountId || activeCompanyAccount() !== accountId) return;
    setRemoving(true);
    try {
      const deleted =
        companies.find((row) => row.id === removeId) ?? (await listCompanies(accountId)).find((row) => row.id === removeId);
      if (activeCompanyAccount() !== accountId) return;
      await deleteCompany(removeId, accountId);
      if (activeCompanyAccount() !== accountId) return;
      const rows = await listCompanies(accountId);
      if (activeCompanyAccount() !== accountId) return;
      setCompanies(rows);
      closeCompanyDraft();
      setRemoveId(null);
      if (app.signedIn && app.spreadsheetId) {
        const pushed = await pushCompaniesToSheet(app.spreadsheetId, rows, { replace: true });
        if (activeCompanyAccount() !== accountId) return;
        if (pushed && deleted) forgetDeletedCompany(deleted, accountId);
        setNote(pushed ? "ลบบริษัทแล้ว" : COMPANY_SAVED_SHEET_PUSH_FAILED);
      } else {
        setNote("ลบบริษัทแล้ว");
      }
    } finally {
      setRemoving(false);
    }
  }

  const body = (
    <>
      <SectionHead title="บริษัท" />
      <div className="flex flex-col gap-3">
        <button
          type="button"
          disabled={!app.signedIn}
          className={`settings-add-company settings-company-row spring inline-flex w-fit min-h-12 items-center gap-2.5 rounded-2xl px-4 text-sm text-ink touch-manipulation disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`}
          onClick={() => {
            if (!app.signedIn) return;
            const next = emptyCompany();
            next.isDefault = companies.length === 0;
            openCompanyDraft(next, true);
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
              className={`settings-company-row min-h-16 w-full rounded-2xl px-4 py-3 text-start touch-manipulation ${focusRing}`}
              onClick={() => {
                openCompanyDraft(company, false);
              }}
            >
              <span className="flex w-full min-w-0 items-start gap-3">
                <CompanyMark logo={company.logo ?? undefined} />
                <span className="company-row-text grid min-w-0 flex-1 grid-cols-1 gap-x-2 gap-y-0.5 md:grid-cols-[minmax(0,1fr)_auto]">
                  <span className="text-sm text-ink break-words md:col-start-1 md:row-start-1">
                    {company.legalName}
                  </span>
                  {company.branch ? (
                    <span className="max-md:col-start-1 max-md:row-start-2 md:col-span-2 md:row-start-2 block truncate text-xs text-muted">
                      {company.branch}
                    </span>
                  ) : null}
                  {company.isDefault ? (
                    <span
                      className={`company-default-badge w-fit whitespace-nowrap rounded-full px-2 py-0.5 text-[0.6875rem] leading-none max-md:col-start-1 max-md:mt-0.5 md:col-start-2 md:row-start-1 md:mt-0 md:self-center ${company.branch ? "max-md:row-start-3" : "max-md:row-start-2"}`}
                    >
                      ค่าเริ่มต้น
                    </span>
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
        dismissOnEscape={!unsavedOpen}
        onDismiss={() => {
          if (!saving && !unsavedOpen) requestCloseCompanyDraft();
        }}
        contentClassName="mx-auto w-full max-w-[min(34rem,calc(100%-0.5rem))]"
      >
        {draft ? (
          <form
            role="dialog"
            aria-modal="true"
            aria-label={fresh ? "บริษัทใหม่" : "แก้ไขบริษัท"}
            className="company-form-shell glass-card flex h-auto max-h-[min(90dvh,42rem)] flex-col overflow-hidden rounded-3xl px-3 pt-4 sm:px-5"
            onSubmit={(event) => {
              event.preventDefault();
              void persist();
            }}
          >
            <header className="shrink-0 space-y-2 border-b border-[var(--line)] pb-3">
              <PageHeader
                title={fresh ? "บริษัทใหม่" : "แก้ไขบริษัท"}
                titleAddon={
                  draft.isDefault ? (
                    <span className="company-default-badge inline-flex shrink-0 translate-y-1 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[0.6875rem] leading-none">
                      ค่าเริ่มต้น
                    </span>
                  ) : null
                }
              />
              {note ? <FieldInlineError>{note}</FieldInlineError> : null}
            </header>
            <div className="company-form-body po-editor-scroll min-h-0 min-w-0 flex-1 overflow-x-auto overflow-y-auto overscroll-contain py-3">
              <section className="company-form-section space-y-2">
                <SectionHead
                  icon={UiIcons.building}
                  title="ข้อมูลพื้นฐานบนเอกสาร"
                  hint="ใช้กับเอกสารทุกชนิด"
                />
                <Field label="ชื่อบริษัท" error={legalNameError} errorId={legalNameA11y.errorId}>
                  <TextInput
                    className={companyTextInputClass}
                    value={draft.legalName}
                    {...legalNameA11y.ariaForError(legalNameError)}
                    onChange={(event) => {
                      patch({ legalName: event.target.value });
                      if (legalNameError) setLegalNameError(null);
                    }}
                    onBlur={() => setLegalNameError(validateCompanyLegalName(draft.legalName))}
                    required
                  />
                </Field>
                <div className="company-form-short-row grid grid-cols-2 gap-2 sm:gap-3">
                  <Field label="สาขา">
                    <TextInput
                      className={companyTextInputClass}
                      placeholder="สำนักงานใหญ่ หรือ สาขาที่ 00001"
                      value={draft.branch}
                      onChange={(event) => patch({ branch: event.target.value })}
                    />
                  </Field>
                  <Field label="รหัสสาขา">
                    <TextInput
                      className={`${companyTextInputClass} num`}
                      placeholder="00000"
                      value={draft.branchCode}
                      onChange={(event) => patch({ branchCode: event.target.value })}
                    />
                  </Field>
                  <Field label="เลขประจำตัวผู้เสียภาษี" error={taxIdError} errorId={taxIdA11y.errorId}>
                    <TextInput
                      className={companyTextInputClass}
                      value={draft.taxId}
                      {...taxIdA11y.ariaForError(taxIdError)}
                      onChange={(event) => {
                        patch({ taxId: formatThaiTaxId(event.target.value) });
                        if (taxIdError) setTaxIdError(null);
                      }}
                      onBlur={() => setTaxIdError(validateCompanyTaxId(draft.taxId))}
                      inputMode="numeric"
                    />
                  </Field>
                </div>
                <CompanyAddressFields
                  value={draft.address}
                  shortInputClass={companyTextInputClass}
                  onChange={(address) => patch({ address })}
                />
                <div className="company-form-short-row grid grid-cols-2 gap-2 sm:gap-3">
                  <Field label="โทรศัพท์" error={phoneError} errorId={phoneA11y.errorId}>
                    <TextInput
                      className={companyTextInputClass}
                      value={draft.phone}
                      {...phoneA11y.ariaForError(phoneError)}
                      onChange={(event) => {
                        patch({ phone: formatThaiPhone(event.target.value) });
                        if (phoneError) setPhoneError(null);
                      }}
                      onBlur={() => setPhoneError(validateCompanyPhone(draft.phone))}
                      inputMode="tel"
                      autoComplete="tel"
                    />
                  </Field>
                  <Field label="อีเมล" htmlFor="company-email" error={emailError} errorId={emailA11y.errorId}>
                    <TextInput
                      className={companyTextInputClass}
                      id="company-email"
                      name="organization_email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={draft.email}
                      {...emailA11y.ariaForError(emailError)}
                      onChange={(event) => {
                        patch({ email: event.target.value.replace(/[\r\n]+/g, " ").trimStart() });
                        if (emailError) setEmailError(null);
                      }}
                      onBlur={() => setEmailError(validateCompanyEmail(draft.email))}
                    />
                  </Field>
                </div>
                <Field label="ชื่อผู้ออกเอกสารหลัก">
                  <p className="mb-1.5 text-xs text-muted">{COMPANY_FORM_BUYER_NAME_HINT}</p>
                  <TextInput
                    className={companyTextInputClass}
                    value={draft.buyerName}
                    onChange={(event) => patch({ buyerName: event.target.value })}
                  />
                </Field>
              </section>
              <section className="company-form-section mt-3 space-y-2 border-t border-[var(--line)] pt-3">
                <SectionHead icon={UiIcons.docBilling} title="ช่องทางรับชำระ" hint={COMPANY_FORM_PAYMENT_HINT} />
                <FieldInlineError>{uploadError}</FieldInlineError>
                <Field label="ธนาคาร">
                  <div className="flex items-center gap-2">
                    <ThaiBankPicker
                      value={draft.bankName}
                      disabled={saving}
                      onPick={patchBankName}
                    />
                    <TextInput
                      className={`${companyTextInputClass} min-w-0 flex-1`}
                      value={draft.bankName}
                      onChange={(event) => patchBankName(event.target.value)}
                    />
                  </div>
                </Field>
                <div className="company-form-short-row grid grid-cols-2 gap-2 sm:gap-3">
                  <Field label="เลขบัญชี">
                    <ThaiBankAccountNumberInput
                      bankName={draft.bankName}
                      className={companyTextInputClass}
                      value={draft.bankAccountNumber}
                      error={bankAccountError}
                      disabled={saving}
                      onChange={(formatted) => {
                        patch({ bankAccountNumber: formatted });
                        if (bankAccountError) setBankAccountError(null);
                      }}
                      onBlur={() => {
                        const bank = matchThaiBank(draft.bankName);
                        const err = validateThaiBankAccountDigits(
                          stripThaiBankAccountDigits(draft.bankAccountNumber),
                          thaiBankAccountFormatKind(bank?.code),
                        );
                        setBankAccountError(err);
                      }}
                    />
                  </Field>
                  <Field label="ชื่อบัญชี">
                    <TextInput
                      className={companyTextInputClass}
                      value={draft.bankAccountName}
                      onChange={(event) => patch({ bankAccountName: event.target.value })}
                    />
                  </Field>
                  <Field label="พร้อมเพย์">
                    <TextInput
                      className={companyTextInputClass}
                      value={draft.promptPayId}
                      onChange={(event) => patch({ promptPayId: formatPromptPayDisplay(event.target.value) })}
                    />
                  </Field>
                  <Field label="เงื่อนไขชำระเริ่มต้น">
                    <TextInput
                      className={companyTextInputClass}
                      value={draft.paymentTerms}
                      onChange={(event) => patch({ paymentTerms: event.target.value })}
                    />
                  </Field>
                </div>
              </section>
              <section className="company-form-section mt-3 space-y-2 border-t border-[var(--line)] pt-3">
                <SectionHead
                  icon={UiIcons.fileQuote}
                  title="เงื่อนไขใบเสนอราคาเริ่มต้น"
                  hint={COMPANY_FORM_PQT_DEFAULTS_HINT}
                />
                <div className="company-form-short-row grid grid-cols-2 gap-2 sm:gap-3">
                  <Field label="ยืนราคา">
                    <TextInput
                      className={companyTextInputClass}
                      value={draft.quoteValidityText}
                      onChange={(event) => patch({ quoteValidityText: event.target.value })}
                    />
                  </Field>
                  <Field label="มัดจำ">
                    <TextInput
                      className={companyTextInputClass}
                      value={draft.quoteDepositTerms}
                      onChange={(event) => patch({ quoteDepositTerms: event.target.value })}
                    />
                  </Field>
                </div>
              </section>
              <section className="company-form-section mt-3 space-y-2 border-t border-[var(--line)] pt-3">
                <SectionHead icon={UiIcons.image} title="รูปบนเอกสาร" hint={COMPANY_FORM_ASSETS_HINT} />
                <div className="company-form-assets grid grid-cols-3 items-start gap-2 sm:gap-3">
                  <CompanyImageUpload
                    fieldLabel="โลโก้"
                    clearTitle="ลบโลโก้?"
                    image={draft.logo}
                    disabled={saving}
                    onPick={(logo) => {
                      setUploadError(null);
                      patch({ logo });
                    }}
                    onClear={() => patch({ logo: null })}
                    onError={setUploadError}
                  />
                  <CompanyImageUpload
                    fieldLabel="ลายเซ็น"
                    clearTitle="ลบลายเซ็น?"
                    image={draft.signature}
                    disabled={saving}
                    onPick={(signature) => {
                      setUploadError(null);
                      patch({ signature });
                    }}
                    onClear={() => patch({ signature: null })}
                    onError={setUploadError}
                  />
                  <CompanyImageUpload
                    fieldLabel="QR พร้อมเพย์"
                    clearTitle="ลบ QR พร้อมเพย์?"
                    image={draft.promptPayQr}
                    disabled={saving}
                    onPick={(promptPayQr) => {
                      setUploadError(null);
                      patch({ promptPayQr });
                    }}
                    onClear={() => patch({ promptPayQr: null })}
                    onError={setUploadError}
                  />
                </div>
              </section>
            </div>
            <footer className="company-form-footer flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] px-0 pb-1 pt-3">
                <div className="flex flex-wrap gap-2">
                  {!fresh && !draft.isDefault ? (
                    <Button
                      type="button"
                      variant="quiet"
                      className="company-default-badge"
                      disabled={saving}
                      onClick={() => {
                        const accountId = app.accountId;
                        if (!accountId || activeCompanyAccount() !== accountId) return;
                        const next = { ...draft, isDefault: true, updatedAt: new Date().toISOString() };
                        setDraft(next);
                        void saveCompany(next, accountId).then(async () => {
                          if (activeCompanyAccount() !== accountId) return;
                          let rows: CompanyRecord[];
                          if (app.signedIn && app.spreadsheetId) {
                            const pushed = await pushCompaniesToSheet(app.spreadsheetId, [next]);
                            if (activeCompanyAccount() !== accountId) return;
                            if (!pushed) setNote(COMPANY_SAVED_SHEET_PUSH_FAILED);
                            rows = await listCompanies(accountId);
                          } else {
                            rows = await listCompanies(accountId);
                          }
                          if (activeCompanyAccount() !== accountId) return;
                          setCompanies(rows);
                          draftBaselineRef.current = snapshotFromCompany(next);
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
                      <DeleteTrashGlyph size={16} />
                      ลบ
                    </Button>
                  ) : null}
                  <OverlayCloseIconButton
                    className="!size-10 min-h-10 min-w-10"
                    disabled={saving}
                    onClick={requestCloseCompanyDraft}
                  />
                  <Button type="submit" variant="confirm" className="min-h-10 min-w-[5.5rem] rounded-2xl px-3 text-sm">
                    {saving ? "กำลังบันทึก…" : "บันทึก"}
                  </Button>
                </div>
            </footer>
          </form>
        ) : null}
      </DismissibleOverlay>

      {note && !draft && inferNoticeKind(note) === "success" ? (
        <PageFeedback message={note} onDismiss={() => setNote("")} />
      ) : null}

      <DismissibleOverlay
        open={unsavedOpen}
        onDismiss={() => setUnsavedOpen(false)}
        zIndexClass="z-[110]"
        contentClassName="mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]"
      >
        <div role="alertdialog" aria-modal="true" aria-labelledby="company-unsaved-title">
          <AppDialogShell
            titleId="company-unsaved-title"
            title="บันทึกการเปลี่ยนแปลง?"
            description={
              <div className="w-full space-y-2 text-start">
                <p className="text-sm text-muted">มีการแก้ไขดังนี้</p>
                <ul className="max-h-[min(40vh,16rem)] space-y-1.5 overflow-y-auto overscroll-contain text-sm">
                  {unsavedChanges.map((row) => (
                    <li key={row.label} className="glass-chip rounded-xl px-2.5 py-2">
                      <p className="text-ink">{row.label}</p>
                      <p className="mt-0.5 text-muted">
                        {row.from}
                        <span className="px-1 text-ink" aria-hidden>
                          →
                        </span>
                        {row.to}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            }
            descriptionClassName="w-full max-w-none"
            icon={
              <LucideGlyph icon={UiIcons.fileSpreadsheet} size={22} className="text-[var(--emerald)]" />
            }
            iconToneClass="app-dialog-icon--info"
            actions={
              <div className="grid grid-cols-1 gap-2 pt-0.5 sm:grid-cols-3">
                <Button
                  type="button"
                  variant="cancel"
                  className="min-h-11 w-full rounded-2xl"
                  disabled={saving}
                  onClick={() => setUnsavedOpen(false)}
                >
                  กลับไปแก้ไข
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  className="min-h-11 w-full rounded-2xl"
                  disabled={saving}
                  onClick={closeCompanyDraft}
                >
                  ไม่บันทึก
                </Button>
                <Button
                  type="button"
                  variant="confirm"
                  className="min-h-11 w-full rounded-2xl"
                  disabled={saving}
                  onClick={() => {
                    setUnsavedOpen(false);
                    void persist();
                  }}
                >
                  บันทึก
                </Button>
              </div>
            }
          />
        </div>
      </DismissibleOverlay>

      <ConfirmDialog
        open={removeId != null}
        onDismiss={() => !removing && setRemoveId(null)}
        title="ลบบริษัทนี้?"
        description="ใบที่ออกไปแล้วใน Drive ยังอยู่"
        confirmLabel={removing ? "กำลังลบ…" : "ลบ"}
        pending={removing}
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
