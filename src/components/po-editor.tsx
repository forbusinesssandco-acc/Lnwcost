"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  startTransition,
  type ChangeEvent,
} from "react";
import { useApp } from "@/components/app-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { OperationProgressDialog } from "@/components/operation-progress-dialog";
import { PageFeedback } from "@/components/page-feedback";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { GlassSelect } from "@/components/glass-select";
import { SheetSuggest, sheetSuggestAreaClass } from "@/components/sheet-suggest";
import {
  Button,
  Field,
  GlassHintIconButton,
  PageHeader,
  QtyStepper,
  SectionHead,
  TextInput,
  ThaiDateInput,
  focusRing,
} from "@/components/ui";
import { lineItemDisplayFromParts, mergePoLineDescription, splitPoLineDescription } from "@/lib/line-item-display";
import { UNKNOWN_SUPPLIER_LABEL } from "@/constants/supplier-display";
import { matchesCompany } from "@/lib/companies/own-party";
import { catalogPartyByName, unifiedSheetParties } from "@/lib/parties/catalog-party";
import { filterOwnCompaniesFromVendors } from "@/lib/parties/catalog-vendors";
import { useSheetCatalog } from "@/hooks/use-sheet-catalog";
import type { PoCatalogItem, PoCatalogSupplier } from "@/lib/sheets/google";
import { poTotals } from "@/lib/po/money";
import { formatQuickCompareFieldInput } from "@/lib/quick-compare";
import { formatBaht, formatQtyAmount, parseQtyNumber } from "@/utils/format";
import { ensureCompaniesWithSheet, loadSettingsCompanies } from "@/lib/sheets/pull-companies";
import {
  listIssuedPos,
  listIssuedQuotes,
  rememberIssuedPo,
  rememberIssuedQuote,
  saveCompany,
  purgeUnsavedIssuedDocs,
  type CompanyRecord,
} from "@/lib/companies/store";
import {
  allocateCompanyDocNumber,
  collectIssuedNumbersForKind,
  companyDocNumberRules,
} from "@/lib/companies/issued-numbers";
import { formatThaiPhone } from "@/lib/format/thai-phone";
import { joinPartyPhones } from "@/lib/parties/format-phones";
import { contactPersonOnly } from "@/lib/parties/seller-from-draft";
import { normalizeFlexibleDate } from "@/lib/dates";
import { poCompanyForPdf } from "@/lib/po/po-company-for-pdf";
import {
  type BillingIncludedInvoice,
  serializeBillingIncludedInvoices,
} from "@/lib/po/billing-note";
import { issuedDocDrivePdfFileName } from "@/lib/po/drive-pdf-name";
import { buildPurchaseOrderPdf, issuedDocPdfFileName, loadPoFont } from "@/lib/po/pdf";
import {
  consumeNextSeqOnceRule,
} from "@/lib/po/doc-number-rules";
import { resolveIssuerNameForDocument } from "@/lib/po/doc-number-rules";
import { companyDefaultsForIssuedDoc } from "@/lib/po/company-defaults-for-issued-doc";
import { gateIssuedDocDocumentFields } from "@/lib/po/issued-doc-document-fields";
import { issuedDocFields } from "@/lib/po/issued-doc-fields";
import {
  issuedDocKindLabel,
  issuedKindDriveFolderTitle,
  issuedKindSpreadsheetTitle,
} from "@/lib/po/issued-doc-labels";
import { isCustomerSalesMode, SALES_DOC_EDITOR, type SalesDocEditorMode } from "@/lib/po/sales-doc-mode";
import {
  defaultSignatureSlotDrafts,
  signatureDatesForSheet,
  signatureSlotsFromDrafts,
  type SignatureSlotEditorDraft,
} from "@/lib/po/signature-slots";
import type { PoLaunch, PoLaunchLine } from "@/lib/po/types";
import { ensureIssuedKindFolder } from "@/lib/drive/issued-kind-folder";
import { placePurchaseFromPo } from "@/lib/purchase/place-order";
import { pushCompaniesToSheet } from "@/lib/sheets/push-companies";
import type { IssuedDocSheetInput } from "@/lib/sheets/build-issued-doc";
import { pushIssuedDocToSheet } from "@/lib/sheets/push-issued-doc";
import { forgetSheet, readLinkedSheets, rememberSheet } from "@/lib/linked-sheets";
import { importSheetDisplayTitle, resolveIssuedDocSpreadsheetId } from "@/lib/import-save-target";
import { DATABASE_SHEET_TITLE } from "@/lib/sheet-title";
import { SyncTargetSummary } from "@/components/sync-target-summary";
import { createLinkedSpreadsheet } from "@/lib/sheets/bootstrap-spreadsheet";
import { createSmoothPercent } from "@/lib/smooth-percent";
import { SheetBootstrapConfirm } from "@/components/sheet-bootstrap-confirm";
import { PoReferenceDocumentsButton } from "@/components/po-reference-documents";

export type { SalesDocEditorMode };

type IssuedDocEditorHostProps = {
  embedInHostOverlay?: boolean;
  onHostDismissBlockedChange?: (blocked: boolean) => void;
};

function pdfFile(bytes: Uint8Array, fileName: string): File {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy], fileName, { type: "application/pdf" });
}

function qtyOf(value: string): number {
  return parseQtyNumber(value);
}

function lineAmount(line: PoLaunchLine): string {
  return poTotals(
    [{ quantity: line.quantity, unitPrice: line.unitPrice, discount: line.discount }],
    "0",
    false,
  ).lineAmounts[0]!;
}

function newPoLine(partial?: Partial<PoLaunchLine>): PoLaunchLine {
  return normalizePoLaunchLine({
    id: crypto.randomUUID(),
    description: "",
    itemDetail: "",
    quantity: "1",
    unit: "",
    unitPrice: "",
    discount: "0",
    ...partial,
  });
}

function qtyLabel(value: string): string {
  const n = qtyOf(value);
  if (n <= 0) return "1";
  return formatQtyAmount(n);
}

function poLineNameAndDetail(line: PoLaunchLine): { primary: string; detail: string } {
  if (line.itemDetail !== undefined) {
    return { primary: line.description, detail: line.itemDetail };
  }
  const split = splitPoLineDescription(line.description);
  return { primary: split.primary, detail: split.secondary };
}

function poLineDescriptionForExport(line: PoLaunchLine): string {
  const { primary, detail } = poLineNameAndDetail(line);
  return mergePoLineDescription(primary, detail);
}

function normalizePoLaunchLine(line: PoLaunchLine): PoLaunchLine {
  if (line.itemDetail !== undefined) return line;
  const split = splitPoLineDescription(line.description);
  return {
    ...line,
    description: split.primary,
    itemDetail: split.secondary,
  };
}

const poLineShell =
  "rounded-xl border border-[var(--line)] bg-[var(--glass-fill-subtle)] shadow-[0_1px_2px_rgba(58,82,120,0.08)]";
const poLineText = "text-[0.6875rem] font-normal leading-[1.125rem]";
const poLineTitleText = "text-sm font-normal leading-snug";
const poLineMetricRow = "inline-flex h-[1.125rem] items-center";
const poLineMetricLabelClass = `${poLineText} shrink-0 font-[var(--font-sarabun)] text-muted`;
const poLineMetricShell = `${poLineShell} inline-flex min-h-8 w-fit max-w-full shrink-0 items-center gap-1.5 overflow-visible px-2 py-1`;
/** Same vertical footprint as metric chips, without border (e.g. รวม). */
const poLineMetricReadoutShell = "inline-flex min-h-8 w-fit max-w-none shrink-0 items-center gap-1.5 overflow-visible px-2 py-1";
const poLineGrandTotalText = "text-xs font-normal leading-5";
const poLineGrandTotalRow = "inline-flex h-5 items-center";
const poLineFieldInputReset = `m-0 h-[1.125rem] min-h-0 shrink-0 border-0 bg-transparent p-0 outline-none [field-sizing:content] ${focusRing}`;
const poLineMetricCell = "grid h-[1.125rem] shrink-0 place-items-center";
const poLineMetricLabelInner = "text-[0.6875rem] font-normal leading-none font-[var(--font-sarabun)] text-muted";
const poLineMetricValueInner = (numeric?: boolean, numericFull?: boolean) =>
  `text-[0.6875rem] font-normal leading-none shrink-0 text-ink ${
    numeric
      ? `num tabular-nums ${numericFull ? "whitespace-nowrap" : "max-w-[9ch] truncate"}`
      : "font-[var(--font-sarabun)]"
  }`;
const poLineDescriptionField = `po-line-description m-0 min-h-[1.375rem] w-full resize-none border-0 bg-transparent p-0 outline-none [field-sizing:content] ${focusRing} ${poLineTitleText} whitespace-pre-wrap break-words text-ink`;

function PoLineMetricInput({
  label,
  labelTitle,
  value,
  inputMode,
  numeric,
  numericFull,
  onChange,
}: {
  label: string;
  labelTitle?: string;
  value: string;
  inputMode?: "decimal" | "text";
  numeric?: boolean;
  numericFull?: boolean;
  onChange: (next: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  const hint = labelTitle ?? label;
  const stripped = value.replace(/,/g, "").trim();
  const displayValue =
    numeric && !focused && stripped ? formatBaht(stripped) : value;
  return (
    <label className={`${poLineMetricShell} cursor-text`} title={hint}>
      <span className={poLineMetricCell}>
        <span className={poLineMetricLabelInner}>{label}</span>
      </span>
      <span className={poLineMetricCell}>
        <input
          type="text"
          aria-label={hint}
          title={displayValue}
          value={displayValue}
          inputMode={inputMode === "decimal" ? "decimal" : undefined}
          className={`po-line-metric-input ${poLineFieldInputReset} ${poLineMetricValueInner(numeric, numericFull)} !leading-none`}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            if (numeric && stripped) onChange(formatBaht(stripped));
          }}
          onChange={(event) =>
            onChange(numeric ? formatQuickCompareFieldInput(event.target.value) : event.target.value)
          }
        />
      </span>
    </label>
  );
}

function PoLineTotalReadout({ total }: { total: string }) {
  return (
    <div className={poLineMetricReadoutShell} title={`รวม ${total}`}>
      <span className={`${poLineMetricRow} ${poLineMetricLabelClass}`}>รวม</span>
      <span
        className={`${poLineMetricRow} ${poLineText} num shrink-0 whitespace-nowrap text-ink tabular-nums`}
      >
        {total}
      </span>
    </div>
  );
}

function PoGrandTotalReadout({ total }: { total: string }) {
  return (
    <div className={poLineMetricReadoutShell} title={`ยอดรวมทั้งหมด ${total}`}>
      <span className={`${poLineGrandTotalRow} ${poLineGrandTotalText} shrink-0 font-[var(--font-sarabun)] text-muted`}>
        ยอดรวมทั้งหมด
      </span>
      <span
        className={`${poLineGrandTotalRow} ${poLineGrandTotalText} num shrink-0 whitespace-nowrap text-ink tabular-nums`}
      >
        {total}
      </span>
    </div>
  );
}

function PoLineQtyControl({
  description,
  index,
  quantity,
  onQuantity,
  onStep,
}: {
  description: string;
  index: number;
  quantity: string;
  onQuantity: (next: string) => void;
  onStep: (delta: number) => void;
}) {
  const title = description || `รายการ ${index + 1}`;
  return (
    <QtyStepper
      density="po"
      value={quantity}
      itemLabel={title}
      minQty={1}
      onStep={onStep}
      onChange={onQuantity}
      onBlur={() => onQuantity(qtyLabel(quantity))}
    />
  );
}

function PoLineEditorRow({
  line,
  index,
  onPatch,
  onRemove,
  onStepQty,
  taxLineMeta,
  deliveryNote,
}: {
  line: PoLaunchLine;
  index: number;
  onPatch: (partial: Partial<PoLaunchLine>) => void;
  onRemove: () => void;
  onStepQty: (delta: number) => void;
  taxLineMeta?: boolean;
  deliveryNote?: boolean;
}) {
  const { primary, detail } = poLineNameAndDetail(line);

  return (
    <li className="po-line-row grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_auto_auto] grid-rows-[auto_auto] items-start gap-x-2 gap-y-2.5 border-b border-[color-mix(in_srgb,var(--emerald-ink)_20%,var(--line))] py-3 last:border-b-0 last:pb-0 first:pt-0">
      <span
        className={`col-start-1 row-span-2 row-start-1 num min-w-[2.25rem] shrink-0 self-start pt-0.5 text-end font-[var(--font-sarabun)] tabular-nums tracking-tight text-muted ${poLineTitleText}`}
        aria-hidden
      >
        #{index + 1}
      </span>
      <div className="col-start-2 row-start-1 flex min-w-0 flex-col gap-0.5 overflow-visible pt-0.5">
        <textarea
          rows={1}
          aria-label={`ชื่อรายการ ${index + 1}`}
          value={primary}
          placeholder="ชื่อรายการ"
          className={poLineDescriptionField}
          onChange={(event) =>
            onPatch({
              description: event.target.value,
              itemDetail: detail,
            })
          }
        />
        {detail.trim() ? (
          <textarea
            rows={Math.max(1, detail.split(/\r?\n/).length)}
            aria-label={`รายละเอียดรายการ ${index + 1}`}
            value={detail}
            className={`${poLineDescriptionField} min-h-[1.125rem] text-xs leading-snug text-muted`}
            onChange={(event) =>
              onPatch({
                description: primary,
                itemDetail: event.target.value,
              })
            }
          />
        ) : null}
      </div>
      <div className="col-start-3 row-start-1 flex shrink-0 justify-center self-start pt-0.5">
        <PoLineQtyControl
          description={line.description}
          index={index}
          quantity={line.quantity}
          onQuantity={(quantity) => onPatch({ quantity })}
          onStep={onStepQty}
        />
      </div>
      <button
        type="button"
        className={`col-start-4 row-start-1 glass-btn flex size-[1.375rem] shrink-0 items-center justify-center self-start rounded-md touch-manipulation pt-0.5 ${focusRing}`}
        aria-label={`ลบ ${line.description || `รายการ ${index + 1}`}`}
        onClick={onRemove}
      >
        <LucideGlyph icon={UiIcons.trash} size={13} className="text-muted" />
      </button>
      <div className="col-start-2 row-start-2 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1.5 overflow-visible pt-0.5 pb-0.5">
        {taxLineMeta ? (
          <>
            <PoLineMetricInput
              label="ชนิด"
              value={line.itemKind ?? ""}
              onChange={(itemKind) => onPatch({ itemKind })}
            />
            <PoLineMetricInput
              label="ประเภท"
              value={line.itemCategory ?? ""}
              onChange={(itemCategory) => onPatch({ itemCategory })}
            />
          </>
        ) : null}
        <PoLineMetricInput label="หน่วย" value={line.unit} onChange={(unit) => onPatch({ unit })} />
        {deliveryNote ? null : (
          <PoLineMetricInput
            label="ราคา"
            labelTitle="ราคา/หน่วย"
            value={line.unitPrice}
            inputMode="decimal"
            numeric
            numericFull
            onChange={(unitPrice) => onPatch({ unitPrice })}
          />
        )}
      </div>
      <div className="col-start-3 row-start-2 flex shrink-0 justify-center self-center pt-0.5 pb-0.5">
        {deliveryNote ? null : <PoLineTotalReadout total={formatBaht(lineAmount(line))} />}
      </div>
    </li>
  );
}

async function signaturePickToPng(file: File): Promise<Blob | null> {
  if (file.size > 2_000_000) return null;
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

function PoDocSignatureSlot({
  slot,
  disabled,
  isCompanySlot,
  onPatch,
  onNote,
}: {
  slot: SignatureSlotEditorDraft;
  disabled: boolean;
  isCompanySlot: boolean;
  onPatch: (partial: Partial<SignatureSlotEditorDraft>) => void;
  onNote: (message: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const previewUrl = useMemo(
    () => (slot.signature ? URL.createObjectURL(slot.signature) : ""),
    [slot.signature],
  );
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 2_000_000) {
      onNote("ลายเซ็นใหญ่เกิน 2 MB");
      return;
    }
    void signaturePickToPng(file).then((blob) => {
      if (!blob) {
        onNote("อ่านไฟล์รูปไม่ได้");
        return;
      }
      onPatch({ signature: blob });
    });
  }

  return (
    <div className="po-signature-slot-col relative isolate flex min-w-0 flex-col gap-2">
      <TextInput
        value={slot.label}
        disabled={disabled}
        aria-label="บทบาทบนลายเซ็น"
        onChange={(event) => onPatch({ label: event.target.value })}
      />
      <Field label="ชื่อ">
        <TextInput value={slot.name} disabled={disabled} onChange={(event) => onPatch({ name: event.target.value })} />
      </Field>
      <div className={isCompanySlot ? undefined : "invisible"} aria-hidden={isCompanySlot ? undefined : true}>
        <Field label="วันลงนาม">
          <div className="flex w-full min-w-0 items-center gap-1">
            <ThaiDateInput
              value={isCompanySlot ? slot.signedDate : ""}
              disabled={disabled || !isCompanySlot}
              compact
              displaySeparator="/"
              className="shrink-0"
              inputClassName="!w-[7.5rem] !min-w-[7.5rem] !max-w-none shrink-0"
              onChange={(signedDate) => {
                if (isCompanySlot) onPatch({ signedDate });
              }}
            />
            <GlassHintIconButton
              hint="ล้างวันที่"
              ariaLabel="ล้างวันที่ลงนาม"
              className="!size-9 shrink-0"
              disabled={!isCompanySlot || disabled || !slot.signedDate.trim()}
              onClick={() => onPatch({ signedDate: "" })}
            >
              <LucideGlyph icon={UiIcons.eraser} size={18} />
            </GlassHintIconButton>
          </div>
        </Field>
      </div>
      <span className="text-sm text-ink">ลายเซ็น</span>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        disabled={disabled}
        onChange={onFileChange}
      />
      <div
        className="flex h-20 w-full items-center justify-center rounded-lg border border-dashed border-[var(--line)] bg-[var(--canvas)]"
        aria-hidden={!previewUrl}
      >
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- blob preview
          <img src={previewUrl} alt="" className="max-h-[4.5rem] max-w-full object-contain" />
        ) : (
          <LucideGlyph icon={UiIcons.image} size={22} className="text-muted" />
        )}
      </div>
      <div className="flex w-full shrink-0 items-center justify-center gap-1">
        <GlassHintIconButton
          hint="เลือกไฟล์"
          ariaLabel="เลือกไฟล์ลายเซ็น"
          className="!size-9 shrink-0"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          <LucideGlyph icon={UiIcons.attachFile} size={18} />
        </GlassHintIconButton>
        <GlassHintIconButton
          hint="ลบรูป"
          ariaLabel="ลบรูปลายเซ็น"
          className="!size-9 shrink-0"
          disabled={disabled || !slot.signature}
          onClick={() => setConfirmClear(true)}
        >
          <LucideGlyph icon={UiIcons.trash} size={18} className="text-[var(--color-destructive)]" />
        </GlassHintIconButton>
      </div>
      <ConfirmDialog
        open={confirmClear}
        onDismiss={() => setConfirmClear(false)}
        title="ลบลายเซ็น?"
        confirmLabel="ลบ"
        onConfirm={() => {
          setConfirmClear(false);
          onPatch({ signature: undefined });
        }}
      />
    </div>
  );
}

function PoForm({
  launch,
  mode,
  onClose,
  onOrdered,
  embedInHostOverlay,
  onHostDismissBlockedChange,
}: {
  launch: PoLaunch;
  mode: SalesDocEditorMode;
  onClose: () => void;
  onOrdered?: () => void;
} & IssuedDocEditorHostProps) {
  const modeConfig = SALES_DOC_EDITOR[mode];
  const docFields = issuedDocFields(modeConfig.issuedDocKind);
  const customerParty = isCustomerSalesMode(mode);
  const quoteDoc = mode === "quote";
  const billingDoc = mode === "billing";
  const invoiceDoc = mode === "invoice";
  const taxInvoiceDoc = mode === "tax-invoice";
  const deliveryDoc = mode === "delivery-note";
  const whtDoc = docFields.whtAmount;
  const app = useApp();
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [number, setNumber] = useState("");
  const [numberTouched, setNumberTouched] = useState(false);
  const numberTouchedRef = useRef(false);
  const [docDate, setDocDate] = useState(launch.docDate);
  const [deliveryDate, setDeliveryDate] = useState(() => launch.dueDate?.trim() ?? "");
  const [paymentTerms, setPaymentTerms] = useState(() => launch.paymentTerms?.trim() ?? "");
  const [customerReferenceNo, setCustomerReferenceNo] = useState(
    () => launch.customerReferenceNo?.trim() ?? "",
  );
  const [remarks, setRemarks] = useState(() => launch.remarks?.trim() ?? "");
  const [projectTitle, setProjectTitle] = useState(() => launch.projectTitle?.trim() ?? "");
  const [quoteValidityText, setQuoteValidityText] = useState(() => launch.quoteValidityText?.trim() ?? "");
  const [quoteDepositTerms, setQuoteDepositTerms] = useState(() => launch.quoteDepositTerms?.trim() ?? "");
  const [quoteWorkScope, setQuoteWorkScope] = useState(() => launch.quoteWorkScope?.trim() ?? "");
  const [includeVat, setIncludeVat] = useState(launch.includeVat);
  const [billingIncludedInvoices, setBillingIncludedInvoices] = useState<BillingIncludedInvoice[]>(
    () => launch.billingIncludedInvoices ?? [],
  );
  const [whtAmount, setWhtAmount] = useState(() => launch.whtAmount?.trim() ?? "");
  const [checkPickupDate, setCheckPickupDate] = useState(() => launch.checkPickupDate?.trim() ?? "");
  const [creditTerms, setCreditTerms] = useState(() => launch.creditTerms?.trim() ?? "");
  const [billingReceivedDate, setBillingReceivedDate] = useState(
    () => launch.billingReceivedDate?.trim() ?? "",
  );
  const [taxInvoiceBookNo, setTaxInvoiceBookNo] = useState(() => launch.taxInvoiceBookNo?.trim() ?? "");
  const [counterpartyBranch, setCounterpartyBranch] = useState(
    () => launch.counterpartyBranch?.trim() ?? "",
  );
  const [issuerBranchCode, setIssuerBranchCode] = useState(() => launch.issuerBranchCode?.trim() ?? "");
  const [counterpartyBranchCode, setCounterpartyBranchCode] = useState(
    () => launch.counterpartyBranchCode?.trim() ?? "",
  );
  const [documentCopyLabel, setDocumentCopyLabel] = useState(() => launch.documentCopyLabel?.trim() ?? "");
  const [confirmRemoveLineId, setConfirmRemoveLineId] = useState<string | null>(null);
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false);
  const [createSaveMode, setCreateSaveMode] = useState<"auto" | "manual">("auto");
  const [manualFolderId, setManualFolderId] = useState("");
  const [manualSheetId, setManualSheetId] = useState("");
  const [sheetBootstrapOpen, setSheetBootstrapOpen] = useState(false);
  const [sheetBootstrapAction, setSheetBootstrapAction] = useState<"order" | "create" | null>(null);
  const [sheetBootstrapPending, setSheetBootstrapPending] = useState(false);
  const [sellerName, setSellerName] = useState(launch.sellerName);
  const [sellerAddress, setSellerAddress] = useState(launch.sellerAddress);
  const [sellerTaxId, setSellerTaxId] = useState(launch.sellerTaxId);
  const [sellerPhone, setSellerPhone] = useState(() => formatThaiPhone(launch.sellerPhone));
  const [sellerMobile, setSellerMobile] = useState(() => formatThaiPhone(launch.sellerMobile ?? ""));
  const [sellerEmail, setSellerEmail] = useState(() => launch.sellerEmail?.trim() ?? "");
  const sellerPhonesForDoc = useMemo(() => joinPartyPhones(sellerPhone, sellerMobile), [sellerPhone, sellerMobile]);
  const [sellerContact, setSellerContact] = useState(() => contactPersonOnly(launch.sellerContact));
  const [signatureSlots, setSignatureSlots] = useState<SignatureSlotEditorDraft[] | null>(null);
  const [lines, setLines] = useState<PoLaunchLine[]>(() =>
    launch.lines.filter((line) => line.description.trim()).map(normalizePoLaunchLine),
  );
  const [itemPickerQuery, setItemPickerQuery] = useState("");
  const [folders, setFolders] = useState<{ id: string; name: string }[]>([]);
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const { suppliers, customers, items } = useSheetCatalog(app.signedIn, app.spreadsheetId);
  const itemDetailKey = items
    .map((item) => `${item.name}\t${item.sku ?? ""}\t${item.spec ?? ""}`)
    .join("\n");
  const [appliedItemDetailKey, setAppliedItemDetailKey] = useState<string | null>(null);
  if (itemDetailKey !== appliedItemDetailKey) {
    setAppliedItemDetailKey(itemDetailKey);
    if (itemDetailKey) {
      setLines((current) => {
        let changed = false;
        const next = current.map((line) => {
          if (line.itemDetail?.trim()) return line;
          const hit = items.find((item) => item.name.trim() === line.description.trim());
          if (!hit) return line;
          const display = lineItemDisplayFromParts(hit.name, hit.sku ?? "", hit.spec ?? "");
          if (!display.secondary.trim()) return line;
          changed = true;
          return { ...line, description: display.primary, itemDetail: display.secondary };
        });
        return changed ? next : current;
      });
    }
  }
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"create" | "order" | "">("");
  const canPlaceOrder = mode === "po" && Boolean(launch.sourceDocId?.trim());
  const ownCompanyIdentities = useMemo(
    () => companies.map((row) => ({ legalName: row.legalName, taxId: row.taxId })),
    [companies],
  );

  const catalogCustomers = useMemo(() => {
    return customers
      .filter((row) => !matchesCompany(row.name, row.taxId, ownCompanyIdentities))
      .sort((a, b) => a.name.localeCompare(b.name, "th"));
  }, [customers, ownCompanyIdentities]);

  const catalogSuppliers = useMemo(() => {
    return filterOwnCompaniesFromVendors(suppliers, ownCompanyIdentities).sort((a, b) =>
      a.name.localeCompare(b.name, "th"),
    );
  }, [suppliers, ownCompanyIdentities]);

  /** ฝ่ายคู่เดียวกันทุกบริบท — รวมแท็บ customers + suppliers; UI เรียก ซัพพลายเออร์ */
  const partyOptions = useMemo(
    () => unifiedSheetParties(catalogCustomers, catalogSuppliers),
    [catalogCustomers, catalogSuppliers],
  );

  const applyCatalogParty = useCallback((party: PoCatalogSupplier, fillAll: boolean) => {
    setSellerName(party.name);
    setSellerAddress((current) => (fillAll ? party.address : current.trim() || party.address));
    setSellerTaxId((current) => (fillAll ? party.taxId : current.trim() || party.taxId));
    setSellerPhone((current) => {
      const next = formatThaiPhone(party.phone);
      return fillAll ? next : current.trim() || next;
    });
    setSellerEmail((current) => {
      const next = party.email.trim();
      return fillAll ? next : current.trim() || next;
    });
    setSellerContact((current) => {
      const next = contactPersonOnly(party.contact);
      return fillAll ? next : current.trim() || next;
    });
  }, []);

  const syncPartyFieldsFromSheet = useCallback(
    (fillAll: boolean) => {
      const hit = catalogPartyByName(sellerName, partyOptions);
      if (hit) applyCatalogParty(hit, fillAll);
    },
    [applyCatalogParty, partyOptions, sellerName],
  );

  useEffect(() => {
    if (!app.spreadsheetId || partyOptions.length === 0) return;
    queueMicrotask(() => syncPartyFieldsFromSheet(false));
  }, [app.spreadsheetId, partyOptions, sellerName, syncPartyFieldsFromSheet]);
  const [orderProgressOpen, setOrderProgressOpen] = useState(false);
  const [orderProgressTitle, setOrderProgressTitle] = useState("กำลังบันทึก");
  const [orderProgressStep, setOrderProgressStep] = useState("");
  const [orderProgressPercent, setOrderProgressPercent] = useState(0);
  const [orderProgressReversing, setOrderProgressReversing] = useState(false);
  const orderProgressLiveRef = useRef(false);
  const orderProgressReversingRef = useRef(false);
  const orderAbortRef = useRef<AbortController | null>(null);
  // eslint-disable-next-line react-hooks/refs -- progress controller reads live gate only inside animation frames
  const [orderProgressCtrl] = useState(() =>
    createSmoothPercent((value) => {
      if (orderProgressLiveRef.current) setOrderProgressPercent(value);
    }),
  );
  const previewRef = useRef("");
  const bytesRef = useRef<Uint8Array | null>(null);
  const pdfPreviewWarmRef = useRef(false);

  useEffect(() => {
    onHostDismissBlockedChange?.(busy !== "" || previewOpen || orderProgressOpen);
    return () => {
      onHostDismissBlockedChange?.(false);
    };
  }, [busy, previewOpen, orderProgressOpen, onHostDismissBlockedChange]);

  const aimOrderProgress = useCallback((percent: number, step: string) => {
    if (orderProgressReversingRef.current) return;
    setOrderProgressStep(step);
    orderProgressCtrl.aim(percent);
  }, [orderProgressCtrl]);

  const beginOrderProgress = useCallback((step: string, title = "กำลังบันทึก") => {
    orderProgressLiveRef.current = true;
    orderProgressReversingRef.current = false;
    setOrderProgressReversing(false);
    setOrderProgressTitle(title);
    setOrderProgressOpen(true);
    orderProgressCtrl.reset(0);
    setOrderProgressStep(step);
    orderProgressCtrl.aim(2);
  }, [orderProgressCtrl]);

  const closeOrderProgress = useCallback(() => {
    orderProgressLiveRef.current = false;
    orderProgressCtrl.stop();
    setOrderProgressOpen(false);
    setOrderProgressReversing(false);
    orderProgressReversingRef.current = false;
  }, [orderProgressCtrl]);

  const finishOrderProgress = useCallback(
    (step: string, then?: () => void) => {
      if (orderProgressReversingRef.current) {
        window.setTimeout(() => {
          closeOrderProgress();
          then?.();
        }, 450);
        return;
      }
      setOrderProgressStep(step);
      orderProgressCtrl.aim(100, false, () => {
        window.setTimeout(() => {
          closeOrderProgress();
          then?.();
        }, 280);
      });
    },
    [closeOrderProgress, orderProgressCtrl],
  );

  const cancelOrderProgress = useCallback(() => {
    if (orderProgressReversingRef.current) return;
    orderAbortRef.current?.abort();
    orderProgressReversingRef.current = true;
    setOrderProgressReversing(true);
    setOrderProgressStep("กำลังยกเลิก");
    orderProgressCtrl.aim(0, true);
  }, [orderProgressCtrl]);

  useEffect(() => {
    let cancelled = false;
    let seededPaymentTerms = false;
    const applyCompanyRows = (rows: CompanyRecord[]) => {
      if (cancelled) return;
      startTransition(() => {
        setCompanies(rows);
        setCompanyId((prev) => {
          if (prev && rows.some((row) => row.id === prev)) return prev;
          const preferred = rows.find((row) => row.isDefault) ?? rows[0];
          return preferred?.id ?? "";
        });
        if (!seededPaymentTerms && docFields.paymentTerms) {
          seededPaymentTerms = true;
          const preferred = rows.find((row) => row.isDefault) ?? rows[0];
          if (preferred) {
            const defaults = companyDefaultsForIssuedDoc(preferred, modeConfig.issuedDocKind);
            setPaymentTerms((current) => current.trim() || defaults.paymentTerms);
          }
        }
      });
    };
    const load = () => {
      void loadSettingsCompanies(
        app.signedIn ? app.spreadsheetId : undefined,
        app.signedIn,
        applyCompanyRows,
      ).then((rows) => {
        applyCompanyRows(rows);
      });
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", load);
    };
  }, [app.spreadsheetId, app.signedIn, docFields.paymentTerms, modeConfig.issuedDocKind]);

  useEffect(() => {
    if (!app.signedIn) return;
    let cancelled = false;
    void fetch("/api/drive/folder")
      .then((response) => response.json())
      .then((data: { folders?: { id: string; name: string }[] }) => {
        if (cancelled) return;
        const rows = data.folders ?? [];
        const seen = new Set<string>();
        const unique = rows.filter((row) => {
          if (seen.has(row.id)) return false;
          seen.add(row.id);
          return true;
        });
        setFolders(unique);
      })
      .catch(() => {
        if (!cancelled) setFolders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [app.signedIn]);

  useEffect(() => {
    if (folders.length === 0) return;
    queueMicrotask(() => {
      setSellerAddress((addr) => {
        const trimmed = addr.trim();
        if (!trimmed || trimmed.includes("\n")) return addr;
        const matchesFolder = folders.some((folder) => folder.name === trimmed);
        const looksLikeAddress = /[\/]|\d{3,}|ถนน|หมู่|ต\.|อ\.|จ\.|แขวง|เขต|เมือง|กรุงเทพ|จังหวัด/i.test(trimmed);
        if (matchesFolder && !looksLikeAddress) return "";
        return addr;
      });
    });
  }, [folders, sellerAddress]);

  const company = companies.find((row) => row.id === companyId) ?? null;

  const companyForPdf = useMemo(() => {
    if (!company) return null;
    const fallbackBuyer = resolveIssuerNameForDocument(company, modeConfig.issuedDocKind, launch.buyerName);
    const issuerName = signatureSlots?.[modeConfig.companySignatureIndex]?.name.trim() || fallbackBuyer;
    return poCompanyForPdf(company, issuerName);
  }, [company, launch.buyerName, signatureSlots, modeConfig.companySignatureIndex, modeConfig.issuedDocKind]);

  useEffect(() => {
    if (!company) {
      queueMicrotask(() => { setSignatureSlots(null); });
      return;
    }
    const config = SALES_DOC_EDITOR[mode];
    queueMicrotask(() => {
      setSignatureSlots(
        defaultSignatureSlotDrafts(
          config.signatureLabels,
          config.companySignatureIndex,
          company,
          config.issuedDocKind,
          launch.buyerName,
          launch.signatureDates,
          launch.signatureDates === undefined ? launch.docDate : undefined,
        ),
      );
    });
  }, [company?.id, mode, launch.buyerName, launch.signatureDates, launch.docDate, company]);

  useEffect(() => {
    if (!company || !quoteDoc) return;
    const defaults = companyDefaultsForIssuedDoc(company, "pqt");
    queueMicrotask(() => {
      setQuoteValidityText((value) => value || defaults.quoteValidityText);
      setQuoteDepositTerms((value) => value || defaults.quoteDepositTerms);
      setQuoteWorkScope((value) => value || defaults.quoteWorkScope);
    });
  }, [company, quoteDoc]);

  function patchSignatureSlot(index: number, partial: Partial<SignatureSlotEditorDraft>) {
    setSignatureSlots((current) => {
      if (!current) return current;
      const next = [...current];
      next[index] = { ...next[index]!, ...partial };
      return next;
    });
  }

  const orderTotals = useMemo(
    () =>
      poTotals(
        lines.map((line) => ({
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discount: line.discount,
        })),
        "0",
        includeVat,
      ),
    [lines, includeVat],
  );

  const itemGroups = useMemo(() => {
    if (items.length === 0) return undefined;
    if (!sellerName.trim()) {
      return [{ label: "จากชีต", options: items }];
    }
    return [
      { label: "ของซัพพลายเออร์นี้", options: items.filter((item) => item.supplierName === sellerName.trim()) },
      { label: "ซัพพลายเออร์อื่น", options: items.filter((item) => item.supplierName !== sellerName.trim()) },
    ];
  }, [items, sellerName]);

  useEffect(() => {
    numberTouchedRef.current = numberTouched;
  }, [numberTouched]);

  useEffect(() => {
    const isoDate = normalizeFlexibleDate(docDate);
    if (!launch || !company || numberTouched || !isoDate) return;
    const kind = modeConfig.issuedDocKind;
    queueMicrotask(() => { setNumber(allocateCompanyDocNumber(company, kind, [], isoDate)); });

    let cancelled = false;
    void (async () => {
      const rules = companyDocNumberRules(company);
      const rule = rules[kind];
      const hadOnce = Boolean(rule.nextSeqOnce && rule.nextSeqOnce.date === isoDate);
      await purgeUnsavedIssuedDocs(company.id, kind);
      if (cancelled || numberTouchedRef.current) return;
      const numbers = await collectIssuedNumbersForKind(company.id, kind, {
        spreadsheetId: app.signedIn ? app.spreadsheetId : undefined,
      });
      if (cancelled || numberTouchedRef.current) return;
      setNumber(allocateCompanyDocNumber(company, kind, numbers, isoDate));
      if (hadOnce) {
        const nextRule = consumeNextSeqOnceRule(rule, isoDate);
        if (nextRule !== rule) {
          const docNumberRules = { ...rules, [kind]: nextRule };
          const patched = { ...company, docNumberRules, updatedAt: new Date().toISOString() };
          await saveCompany(patched);
          setCompanies((rows) => rows.map((row) => (row.id === patched.id ? patched : row)));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [launch, company, docDate, numberTouched, modeConfig, app.signedIn, app.spreadsheetId]);

  useEffect(() => {
    if (!launch || !companyForPdf || !signatureSlots) return;
    let cancelled = false;
    let idleHandle = 0;
    let timer = 0;

    const runPreview = () => {
      void (async () => {
        try {
          const font = await loadPoFont();
          const logo = company?.logo ? new Uint8Array(await company.logo.arrayBuffer()) : null;
          const promptPayQr =
            company?.promptPayQr ? new Uint8Array(await company.promptPayQr.arrayBuffer()) : null;
          const slotsForPdf = await signatureSlotsFromDrafts(
            signatureSlots.map((slot, index) =>
              index === modeConfig.companySignatureIndex ? slot : { ...slot, signedDate: "" },
            ),
          );
          const gated = gateIssuedDocDocumentFields(
            docFields,
            { paymentTerms, deliveryDate, customerReferenceNo, documentCopyLabel },
            "pdf",
          );
          const bytes = await buildPurchaseOrderPdf(
            {
              company: companyForPdf,
              issuedDocLayout: company?.issuedDocLayout,
              logoPng: logo,
              signaturePng: null,
              partyLayout: modeConfig.partyLayout,
              partySectionTitle: modeConfig.partySectionTitle,
              docTitle: modeConfig.docTitle,
              signatureSlots: slotsForPdf,
              issuerContactLabel: modeConfig.issuerContactLabel,
              counterpartyContactLabel: modeConfig.counterpartyContactLabel,
              dueDateLabel: modeConfig.dueDateLabel,
              companySignatureIndex: modeConfig.companySignatureIndex,
              number,
              docDate,
              deliveryDate: gated.deliveryDate ?? "",
              paymentTerms: gated.paymentTerms ?? "",
              customerReferenceNo: gated.customerReferenceNo,
              sellerName,
              sellerAddress,
              sellerTaxId,
              sellerPhone: sellerPhonesForDoc,
              sellerEmail,
              sellerContact,
              lines: lines.map((row) => ({
                ...row,
                description: poLineDescriptionForExport(row),
              })),
              billDiscount: "0",
              includeVat,
              remarks,
              projectTitle: quoteDoc ? projectTitle : undefined,
              quoteValidityText: quoteDoc ? quoteValidityText : undefined,
              quoteDepositTerms: quoteDoc ? quoteDepositTerms : undefined,
              quoteWorkScope: quoteDoc ? quoteWorkScope : undefined,
              billingIncludedInvoices: billingDoc ? billingIncludedInvoices : undefined,
              whtAmount: whtDoc ? whtAmount.trim() || undefined : undefined,
              checkPickupDate: billingDoc ? checkPickupDate.trim() || undefined : undefined,
              creditTerms: billingDoc ? creditTerms.trim() || undefined : undefined,
              billingReceivedDate: billingDoc ? billingReceivedDate.trim() || undefined : undefined,
              taxInvoiceBookNo: taxInvoiceDoc ? taxInvoiceBookNo.trim() || undefined : undefined,
              counterpartyBranch: taxInvoiceDoc ? counterpartyBranch.trim() || undefined : undefined,
              issuerBranchCode: taxInvoiceDoc ? issuerBranchCode.trim() || undefined : undefined,
              counterpartyBranchCode: taxInvoiceDoc ? counterpartyBranchCode.trim() || undefined : undefined,
              documentCopyLabel: gated.documentCopyLabel,
              promptPayQrPng: docFields.paymentBlockPdf ? promptPayQr : null,
            },
            font,
          );
          if (cancelled) return;
          bytesRef.current = bytes;
          const url = URL.createObjectURL(pdfFile(bytes, issuedDocPdfFileName(number)));
          if (previewRef.current) URL.revokeObjectURL(previewRef.current);
          previewRef.current = url;
          setPreviewUrl(url);
          setNote("");
        } catch {
          if (!cancelled) setNote("สร้างตัวอย่างไม่ได้");
        }
      })();
    };

    const schedulePreview = () => {
      timer = window.setTimeout(() => {
        if (!cancelled) runPreview();
      }, 200);
    };

    if (!pdfPreviewWarmRef.current) {
      pdfPreviewWarmRef.current = true;
      if (typeof requestIdleCallback === "function") {
        idleHandle = requestIdleCallback(
          () => {
            if (!cancelled) schedulePreview();
          },
          { timeout: 1400 },
        );
      } else {
        timer = window.setTimeout(() => {
          if (!cancelled) runPreview();
        }, 480);
      }
    } else {
      schedulePreview();
    }

    return () => {
      cancelled = true;
      if (idleHandle) cancelIdleCallback(idleHandle);
      window.clearTimeout(timer);
    };
  }, [
    launch,
    companyForPdf,
    number,
    docDate,
    deliveryDate,
    paymentTerms,
    customerReferenceNo,
    remarks,
    sellerName,
    sellerAddress,
    sellerTaxId,
    sellerPhonesForDoc,
    sellerEmail,
    sellerContact,
    lines,
    includeVat,
    modeConfig,
    signatureSlots,
    company,
    quoteDoc,
    customerParty,
    projectTitle,
    quoteValidityText,
    quoteDepositTerms,
    quoteWorkScope,
    billingDoc,
    invoiceDoc,
    whtDoc,
    billingIncludedInvoices,
    whtAmount,
    checkPickupDate,
    creditTerms,
    billingReceivedDate,
    taxInvoiceDoc,
    deliveryDoc,
    taxInvoiceBookNo,
    counterpartyBranch,
    issuerBranchCode,
    counterpartyBranchCode,
    documentCopyLabel,
    docFields,
  ]);

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  function usableLines(): boolean {
    return lines.some((line) => line.description.trim() && qtyOf(line.quantity) > 0);
  }

  async function remember(drive?: { url?: string; id?: string }) {
    if (!company || !number.trim()) return;
    if (customerParty) {
      const previous = (await listIssuedQuotes(company.id)).find((row) => row.number === number.trim());
      await rememberIssuedQuote({
        id: `${company.id}:${number.trim()}`,
        companyId: company.id,
        kind: modeConfig.issuedDocKind,
        number: number.trim(),
        docDate,
        customerName: sellerName.trim(),
        driveUrl: drive?.url ?? previous?.driveUrl,
        driveFileId: drive?.id ?? previous?.driveFileId,
        createdAt: previous?.createdAt ?? new Date().toISOString(),
      });
    } else {
      const previous = (await listIssuedPos(company.id)).find((row) => row.number === number.trim());
      await rememberIssuedPo({
        id: `${company.id}:${number.trim()}`,
        companyId: company.id,
        number: number.trim(),
        docDate,
        supplierName: sellerName.trim(),
        driveUrl: drive?.url ?? previous?.driveUrl,
        driveFileId: drive?.id ?? previous?.driveFileId,
        createdAt: previous?.createdAt ?? new Date().toISOString(),
      });
    }
    setNumberTouched(true);
  }

  function issuedSheetDocument(driveUrl: string): IssuedDocSheetInput | null {
    if (!company || !companyForPdf) return null;
    const gated = gateIssuedDocDocumentFields(
      docFields,
      { paymentTerms, deliveryDate, customerReferenceNo, documentCopyLabel },
      "sheet",
    );
    return {
      companyId: company.id,
      kind: modeConfig.issuedDocKind,
      docNumber: number.trim(),
      docDate,
      deliveryDate: gated.deliveryDate,
      paymentTerms: gated.paymentTerms,
      referenceNo: gated.customerReferenceNo,
      includedInvoicesJson: billingDoc
        ? serializeBillingIncludedInvoices(billingIncludedInvoices) || undefined
        : undefined,
      whtAmount: whtDoc ? whtAmount.trim() || undefined : undefined,
      checkPickupDate: billingDoc ? checkPickupDate.trim() || undefined : undefined,
      billingReceivedDate: billingDoc ? billingReceivedDate.trim() || undefined : undefined,
      creditTerms: billingDoc ? creditTerms.trim() || undefined : undefined,
      taxInvoiceBookNo: taxInvoiceDoc ? taxInvoiceBookNo.trim() || undefined : undefined,
      counterpartyBranch: taxInvoiceDoc ? counterpartyBranch.trim() || undefined : undefined,
      issuerBranchCode: taxInvoiceDoc ? issuerBranchCode.trim() || undefined : undefined,
      counterpartyBranchCode: taxInvoiceDoc ? counterpartyBranchCode.trim() || undefined : undefined,
      documentCopyLabel: gated.documentCopyLabel,
      signatureDates: signatureSlots
        ? signatureDatesForSheet(signatureSlots, modeConfig.companySignatureIndex)
        : undefined,
      remarks,
      includeVat,
      driveUrl,
      partyName: sellerName.trim(),
      partyAddress: sellerAddress.trim(),
      partyTaxId: sellerTaxId.trim(),
      partyPhone: sellerPhonesForDoc,
      partyEmail: sellerEmail.trim(),
      partyContact: sellerContact.trim(),
      companyName: companyForPdf.legalName.trim(),
      companyAddress: companyForPdf.address.trim(),
      companyTaxId: companyForPdf.taxId.trim(),
      companyPhone: companyForPdf.phone.trim(),
      companyEmail: companyForPdf.email.trim(),
      buyerName: companyForPdf.buyerName.trim(),
      projectTitle: quoteDoc ? projectTitle.trim() : undefined,
      quoteValidityText: quoteDoc ? quoteValidityText.trim() : undefined,
      quoteDepositTerms: quoteDoc ? quoteDepositTerms.trim() : undefined,
      quoteWorkScope: quoteDoc ? quoteWorkScope.trim() : undefined,
      lines: lines
        .filter((line) => line.description.trim() && qtyOf(line.quantity) > 0)
        .map((line) => ({
          id: line.id,
          description: poLineDescriptionForExport(line).trim(),
          quantity: line.quantity.trim(),
          unit: line.unit.trim(),
          unitPrice: line.unitPrice.trim(),
          discount: line.discount.trim() || "0",
          itemKind: line.itemKind?.trim() || undefined,
          itemCategory: line.itemCategory?.trim() || undefined,
        })),
    };
  }

  async function pushEditorToIssuedSheet(
    driveUrl: string,
    spreadsheetId = app.spreadsheetId,
    kindTarget?: { once?: boolean; sheetId?: string },
  ): Promise<{ ok: boolean; error?: string; kindError?: string }> {
    if (!spreadsheetId) return { ok: false, error: "ยังไม่ได้เชื่อมชีต" };
    const document = issuedSheetDocument(driveUrl);
    if (!document) return { ok: false, error: "ข้อมูลบริษัทไม่ครบ" };
    const rows = await ensureCompaniesWithSheet(spreadsheetId, app.signedIn);
    await pushCompaniesToSheet(spreadsheetId, rows);
    return pushIssuedDocToSheet(spreadsheetId, document, {
      accountId: app.accountId,
      kindSheetId: kindTarget?.sheetId,
      kindSheetOnce: kindTarget?.once,
    });
  }

  function dropDeadSpreadsheet(spreadsheetId: string) {
    forgetSheet(app.accountId, spreadsheetId);
    if (app.spreadsheetId === spreadsheetId) app.setSpreadsheetId("");
  }

  async function resolveSpreadsheetForWrite(): Promise<string | null> {
    const id = await resolveIssuedDocSpreadsheetId({
      accountId: app.accountId,
      activeSpreadsheetId: app.spreadsheetId,
      onDropDead: dropDeadSpreadsheet,
    });
    if (!id) return null;
    if (id !== app.spreadsheetId) {
      app.setSpreadsheetId(id);
      rememberSheet(app.accountId, { id, title: "" });
    }
    return id;
  }

  async function createBootstrapSpreadsheet(): Promise<string | null> {
    const created = await createLinkedSpreadsheet();
    if ("error" in created) {
      setNote(created.error);
      return null;
    }
    app.setSpreadsheetId(created.spreadsheetId);
    return created.spreadsheetId;
  }

  const sheetBootstrapHint = useMemo(() => {
    if (sheetBootstrapAction === "order") {
      return "จากนั้นสั่งซื้อ บันทึกรายการและใบสั่งซื้อลงชีตนี้ พร้อมเก็บ PDF ใน Drive";
    }
    return `จากนั้นสร้าง${modeConfig.title} บันทึกหัวใบ รายการ และไฟล์ PDF ลงชีตนี้`;
  }, [sheetBootstrapAction, modeConfig.title]);

  async function confirmBootstrapSpreadsheet() {
    if (sheetBootstrapPending || !sheetBootstrapAction) return;
    setSheetBootstrapPending(true);
    const action = sheetBootstrapAction;
    try {
      const spreadsheetId = await createBootstrapSpreadsheet();
      if (!spreadsheetId) return;
      setSheetBootstrapOpen(false);
      setSheetBootstrapAction(null);
      if (action === "order") await placeOrder(spreadsheetId);
      else await createDocument(spreadsheetId);
    } finally {
      setSheetBootstrapPending(false);
    }
  }

  function openSheetBootstrap(action: "order" | "create") {
    setSheetBootstrapAction(action);
    setSheetBootstrapOpen(true);
  }

  function tryPlaceOrder() {
    if (!app.signedIn) {
      setNote("ล็อกอินก่อนสั่งซื้อ");
      return;
    }
    if (!app.online) {
      setNote("ออฟไลน์ ลองใหม่เมื่อเชื่อมต่อได้");
      return;
    }
    if (!launch.sourceDocId?.trim()) {
      setNote("สั่งซื้อได้จากใบเสนอราคาในกลุ่มนำเข้าเท่านั้น");
      return;
    }
    if (!number.trim() || !usableLines()) {
      setNote(!number.trim() ? "ใส่เลขที่ใบ" : "ใส่รายการอย่างน้อย 1 แถว");
      return;
    }
    if (!bytesRef.current) {
      setNote("ตัวอย่างยังไม่พร้อม");
      return;
    }
    void (async () => {
      const spreadsheetId = app.spreadsheetId.trim() || (await resolveSpreadsheetForWrite());
      if (!spreadsheetId) {
        openSheetBootstrap("order");
        return;
      }
      await placeOrder(spreadsheetId);
    })();
  }

  async function placeOrder(spreadsheetId = app.spreadsheetId) {
    if (!app.signedIn) {
      setNote("ล็อกอินก่อนสั่งซื้อ");
      return;
    }
    if (!app.online) {
      setNote("ออฟไลน์ ลองใหม่เมื่อเชื่อมต่อได้");
      return;
    }
    if (!spreadsheetId) {
      openSheetBootstrap("order");
      return;
    }
    if (!launch.sourceDocId?.trim()) {
      setNote("สั่งซื้อได้จากใบเสนอราคาในกลุ่มนำเข้าเท่านั้น");
      return;
    }
    if (!number.trim() || !usableLines()) {
      setNote(!number.trim() ? "ใส่เลขที่ใบ" : "ใส่รายการอย่างน้อย 1 แถว");
      return;
    }
    const bytes = bytesRef.current;
    if (!bytes) {
      setNote("ตัวอย่างยังไม่พร้อม");
      return;
    }
    const controller = new AbortController();
    orderAbortRef.current = controller;
    beginOrderProgress("สร้างโฟลเดอร์และเอกสาร", "กำลังสั่งซื้อ");
    setBusy("order");
    let orderSucceeded = false;
    let orderSuccessNote = "";
    try {
      const result = await placePurchaseFromPo({
        spreadsheetId,
        sourceDocId: launch.sourceDocId.trim(),
        sourceLineIds: launch.sourceLineIds ?? [],
        queueId: launch.queueId,
        quoteDriveFileId: launch.driveFileId,
        quoteNumber: launch.quoteNumber?.trim() ?? "",
        poNumber: number.trim(),
        purchasedAtRaw: docDate,
        includeVat,
        sellerName: sellerName.trim() || UNKNOWN_SUPPLIER_LABEL,
        accountId: app.accountId,
        lines: lines.map((line) => ({ id: line.id, quantity: line.quantity })),
        sourceQtyByRowId: launch.sourceQtyByRowId ?? {},
        purchaseState: launch.purchaseState ?? "none",
        pdfBytes: bytes,
        hooks: {
          onProgress: aimOrderProgress,
          signal: controller.signal,
        },
      });
      if (!result.ok) {
        if (result.cancelled) {
          setNote("ยกเลิกการสั่งซื้อแล้ว");
        } else {
          setNote(result.error);
        }
        return;
      }
      await remember(result.poFile);
      const poDriveUrl = result.poFile?.url?.trim() ?? "";
      const issued = poDriveUrl ? await pushEditorToIssuedSheet(poDriveUrl, spreadsheetId) : null;
      const docsHint = issued?.ok ? " · ดาวน์โหลด PDF ได้ที่เมนูเอกสาร" : "";
      if (poDriveUrl && issued && !issued.ok) {
        orderSuccessNote = `บันทึกชีตไม่สำเร็จ: ${issued.error ?? "ข้อมูลไม่ครบ"} · สั่งซื้อและไฟล์ใน Drive แล้ว`;
      } else if (issued?.kindError) {
        orderSuccessNote = issued.kindError;
      } else {
        const scopeNote = result.scope === "selected_lines" ? `${result.lineCount} รายการ` : "ทั้งใบ";
        orderSuccessNote = `สั่งซื้อแล้ว · บันทึกชีต (${scopeNote}) · โฟลเดอร์ Drive พร้อมใบ PO${docsHint}`;
      }
      onOrdered?.();
      orderSucceeded = true;
    } finally {
      orderAbortRef.current = null;
      setBusy("");
      if (orderSucceeded) {
        finishOrderProgress("บันทึกครบแล้ว", () => {
          setNote(orderSuccessNote);
          onClose();
        });
      } else if (orderProgressReversingRef.current) {
        window.setTimeout(() => closeOrderProgress(), 450);
      } else {
        closeOrderProgress();
      }
    }
  }

  function canCreateDocument(): boolean {
    if (!app.signedIn) {
      setNote("ล็อกอินก่อนสร้างเอกสาร");
      return false;
    }
    if (!app.online) {
      setNote("ออฟไลน์ ลองใหม่เมื่อเชื่อมต่อได้");
      return false;
    }
    if (!number.trim() || !usableLines()) {
      setNote(!number.trim() ? "ใส่เลขที่ใบ" : "ใส่รายการอย่างน้อย 1 แถว");
      return false;
    }
    if (!sellerName.trim()) {
      setNote("ใส่ชื่อซัพพลายเออร์ก่อนสร้าง");
      return false;
    }
    if (!bytesRef.current) {
      setNote("ตัวอย่างยังไม่พร้อม");
      return false;
    }
    return true;
  }

  function tryCreateDocument() {
    if (!canCreateDocument()) return;
    void (async () => {
      const spreadsheetId = app.spreadsheetId.trim() || (await resolveSpreadsheetForWrite());
      if (!spreadsheetId) {
        openSheetBootstrap("create");
        return;
      }
      setCreateSaveMode("auto");
      setManualFolderId("");
      setManualSheetId("");
      setConfirmCreateOpen(true);
    })();
  }

  const createConfirmLineCount = useMemo(
    () => lines.filter((line) => line.description.trim() && qtyOf(line.quantity) > 0).length,
    [lines],
  );

  const linkedSheetOptions = useMemo(
    () => readLinkedSheets(app.accountId).map((row) => ({ value: row.id, label: importSheetDisplayTitle(row) })),
    [app.accountId, confirmCreateOpen],
  );

  const createConfirmSheetLabel = useMemo(() => {
    const id = app.spreadsheetId.trim();
    if (!id) return DATABASE_SHEET_TITLE;
    const linked = readLinkedSheets(app.accountId).find((row) => row.id === id);
    return importSheetDisplayTitle(linked ?? { id, title: "" });
  }, [app.accountId, app.spreadsheetId]);

  async function uploadPdfToDrive(
    parent: string,
    spreadsheetId = app.spreadsheetId,
    kindTarget?: { once?: boolean; sheetId?: string },
  ): Promise<{ ok: boolean; kindError?: string }> {
    const bytes = bytesRef.current;
    if (!bytes || !company || !companyForPdf || !spreadsheetId) return { ok: false };
    const body = new FormData();
    body.set("file", pdfFile(bytes, issuedDocDrivePdfFileName(number, sellerName)));
    if (parent) body.set("folderId", parent);
    const response = await fetch("/api/drive/upload", { method: "POST", body });
    const data = (await response.json()) as { id?: string; url?: string; error?: string };
    if (!response.ok || !data.id) {
      setNote(data.error ?? "เก็บไฟล์ใน Drive ไม่ได้");
      return { ok: false };
    }
    await remember({ url: data.url, id: data.id });
    const driveUrl = data.url?.trim();
    if (!driveUrl) {
      setNote("บันทึกชีตไม่สำเร็จ: ไม่มีลิงก์ไฟล์หลังอัปโหลด Drive · ไฟล์อยู่ใน Drive แล้ว");
      return { ok: false };
    }
    aimOrderProgress(72, "บันทึกลงชีต");
    const sheet = await pushEditorToIssuedSheet(driveUrl, spreadsheetId, kindTarget);
    if (!sheet.ok) {
      setNote(`บันทึกชีตไม่สำเร็จ: ${sheet.error ?? "ข้อมูลไม่ครบ"} · ไฟล์อยู่ใน Drive แล้ว`);
      return { ok: false };
    }
    return { ok: true, kindError: sheet.kindError };
  }

  async function createDocument(
    spreadsheetId = app.spreadsheetId,
    save: { mode: "auto" | "manual"; folderId?: string; sheetId?: string } = { mode: "auto" },
  ) {
    if (!canCreateDocument()) return;
    if (!spreadsheetId) {
      const resolved = await resolveSpreadsheetForWrite();
      if (!resolved) {
        openSheetBootstrap("create");
        return;
      }
      spreadsheetId = resolved;
    }
    setConfirmCreateOpen(false);
    setBusy("create");
    beginOrderProgress("เตรียมสร้างเอกสาร", `กำลังสร้าง${modeConfig.title}`);
    let created = false;
    let createSuccessNote = `${modeConfig.sheetSavedNote} · ดาวน์โหลดได้ที่เมนูเอกสาร`;
    try {
      const manual = save.mode === "manual";
      let parent = save.folderId?.trim() ?? "";
      if (!manual) {
        aimOrderProgress(15, "สร้างโฟลเดอร์ใน Drive");
        parent = (await ensureIssuedKindFolder(app.accountId, modeConfig.issuedDocKind)).id;
      }
      if (!parent) {
        setNote("เลือกโฟลเดอร์ก่อนสร้าง");
        return;
      }
      aimOrderProgress(42, "อัปโหลด PDF");
      const uploaded = await uploadPdfToDrive(
        parent,
        spreadsheetId,
        manual ? { once: true, sheetId: save.sheetId } : undefined,
      );
      created = uploaded.ok;
      if (uploaded.kindError) createSuccessNote = uploaded.kindError;
    } catch (error) {
      setNote(error instanceof Error ? error.message : "สร้างโฟลเดอร์ Drive ไม่ได้");
    } finally {
      setBusy("");
      if (created) {
        finishOrderProgress("บันทึกครบแล้ว", () => {
          setNote(createSuccessNote);
          onClose();
        });
      } else {
        closeOrderProgress();
      }
    }
  }

  function patchLine(id: string, partial: Partial<PoLaunchLine>) {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...partial } : line)));
  }

  function appendOrMergeLine(candidate: PoLaunchLine) {
    const key = candidate.description.trim();
    if (!key) return;
    setLines((current) => {
      const match = current.find(
        (line) =>
          line.description.trim() === key &&
          line.unit.trim() === candidate.unit.trim() &&
          line.unitPrice.trim() === candidate.unitPrice.trim(),
      );
      if (match) {
        const nextQty = qtyOf(match.quantity) + qtyOf(candidate.quantity);
        return current.map((line) =>
          line.id === match.id ? { ...line, quantity: qtyLabel(String(nextQty)) } : line,
        );
      }
      return [...current, candidate];
    });
  }

  function catalogLineParts(item: PoCatalogItem) {
    return lineItemDisplayFromParts(item.name, item.sku ?? "", item.spec ?? "");
  }

  function addCatalogItem(item: PoCatalogItem) {
    const display = catalogLineParts(item);
    appendOrMergeLine(
      newPoLine({
        description: display.primary,
        itemDetail: display.secondary,
        unit: item.unit,
        unitPrice: item.unitPrice.trim() ? formatBaht(item.unitPrice.replace(/,/g, "")) : "",
        quantity: "1",
      }),
    );
    setItemPickerQuery("");
  }

  function addManualItem() {
    const name = itemPickerQuery.trim();
    if (!name) return;
    // รอบแรกอยู่แค่ในฟอร์ม — ลงชีตตอนกดสร้างเท่านั้น (sales_document_lines)
    appendOrMergeLine(newPoLine({ description: name, quantity: "1" }));
    setItemPickerQuery("");
  }

  function stepLineQty(id: string, delta: number) {
    setLines((current) =>
      current.map((line) => {
        if (line.id !== id) return line;
        const next = Math.max(1, qtyOf(line.quantity) + delta);
        return { ...line, quantity: qtyLabel(String(next)) };
      }),
    );
  }

  const editorShell = (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={modeConfig.title}
        className="po-editor-shell relative glass-card flex max-h-[min(calc(100dvh-2rem-5.75rem-env(safe-area-inset-bottom,0px)),44rem)] flex-col overflow-hidden rounded-3xl px-3 pt-4 sm:max-h-[min(calc(100dvh-3rem),44rem)] sm:px-5 lg:px-6"
      >
        <div className="absolute top-3 right-3 z-20 sm:top-4 sm:right-5">
          <GlassHintIconButton hint="ปิด" ariaLabel="ปิด" disabled={busy !== ""} onClick={onClose}>
            <LucideGlyph icon={UiIcons.close} size={20} className="text-ink" />
          </GlassHintIconButton>
        </div>
        <header className="shrink-0 space-y-2 border-b border-[var(--line)] pb-3 pr-11">
          <PageHeader title={modeConfig.title} />
          {note ? <PageFeedback message={note} onDismiss={() => setNote("")} /> : null}
        </header>
        <div className="po-editor-scroll po-editor-body mt-3 min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
        <div className="po-editor-grid grid w-full min-w-0 gap-x-4 gap-y-3 sm:gap-x-5 lg:min-h-0 lg:items-stretch [&_input.lnw-text-input]:text-sm [&_select]:text-sm [&_textarea]:text-sm [&_button.glass-combobox-field>span]:text-sm [&_button.glass-combobox-field>span]:leading-normal">
          <div className="po-editor-section po-editor-meta flex w-full min-w-0 flex-col">
            <div className="po-editor-section__head">
              <SectionHead icon={UiIcons.fileSheet} title="ข้อมูลเอกสาร" />
            </div>
            {companies.length > 0 ? (
              <Field label="บริษัท" htmlFor="po-company">
                <GlassSelect
                  id="po-company"
                  value={companyId}
                  options={companies.map((row) => ({ value: row.id, label: row.legalName }))}
                  onChange={(nextId) => {
                    const next = companies.find((row) => row.id === nextId);
                    setCompanyId(nextId);
                    if (next) {
                      const defaults = companyDefaultsForIssuedDoc(next, modeConfig.issuedDocKind);
                      if (docFields.paymentTerms) setPaymentTerms(defaults.paymentTerms);
                      if (quoteDoc) {
                        setQuoteValidityText((value) => value || defaults.quoteValidityText);
                        setQuoteDepositTerms((value) => value || defaults.quoteDepositTerms);
                        setQuoteWorkScope((value) => value || defaults.quoteWorkScope);
                      }
                    }
                  }}
                />
              </Field>
            ) : (
              <p className="glass-chip rounded-2xl px-3 py-2 text-sm text-muted">
                ตั้งค่าบริษัทในการตั้งค่าก่อนสร้างเอกสาร — ข้อมูลบริษัทเป็นแหล่งเดียวกับหัว PDF ทุกชนิด
              </p>
            )}
            <div className="grid grid-cols-1 gap-x-2.5 gap-y-2 sm:grid-cols-2 sm:gap-x-3">
              <Field label="เลขที่เอกสาร">
                <TextInput
                  value={number}
                  onChange={(event) => {
                    setNumberTouched(true);
                    setNumber(event.target.value);
                  }}
                />
              </Field>
              <Field label="วันที่เอกสาร">
                <ThaiDateInput value={docDate} onChange={setDocDate} />
              </Field>
              {docFields.secondaryDate ? (
                <Field label={modeConfig.secondaryDateLabel}>
                  <ThaiDateInput value={deliveryDate} onChange={setDeliveryDate} />
                </Field>
              ) : null}
              {docFields.paymentTerms ? (
                <Field label="เงื่อนไขการชำระ">
                  <TextInput value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} />
                </Field>
              ) : null}
              {docFields.customerReferenceNo ? (
                <Field
                  label={
                    mode === "po" ? "เลขที่เอกสารอ้างอิง" : "เลขอ้างอิง QT/PO ลูกค้า"
                  }
                >
                  <TextInput
                    value={customerReferenceNo}
                    onChange={(event) => setCustomerReferenceNo(event.target.value)}
                  />
                </Field>
              ) : null}
              {docFields.documentCopyLabel ? (
                <Field label="ชั้นสำเนาเอกสาร">
                  <TextInput
                    placeholder="ต้นฉบับ / สำเนา"
                    value={documentCopyLabel}
                    onChange={(event) => setDocumentCopyLabel(event.target.value)}
                  />
                </Field>
              ) : null}
            </div>
            {taxInvoiceDoc ? (
              <div className="grid grid-cols-1 gap-x-2.5 gap-y-2 sm:grid-cols-2 sm:gap-x-3">
                <Field label="เล่มที่ใบกำกับภาษี">
                  <TextInput value={taxInvoiceBookNo} onChange={(event) => setTaxInvoiceBookNo(event.target.value)} />
                </Field>
                <Field label="รหัสสาขนผู้ขาย">
                  <TextInput
                    placeholder="00000 / สนญ."
                    value={issuerBranchCode}
                    onChange={(event) => setIssuerBranchCode(event.target.value)}
                  />
                </Field>
                <Field label="สาขาลูกค้า">
                  <TextInput
                    placeholder="สำนักงานใหญ่"
                    value={counterpartyBranch}
                    onChange={(event) => setCounterpartyBranch(event.target.value)}
                  />
                </Field>
                <Field label="รหัสสาขนลูกค้า">
                  <TextInput
                    placeholder="00000 / สาขาที่ 00001"
                    value={counterpartyBranchCode}
                    onChange={(event) => setCounterpartyBranchCode(event.target.value)}
                  />
                </Field>
                <Field label="หัก ณ ที่จ่าย (บาท)">
                  <TextInput
                    className="num"
                    inputMode="decimal"
                    value={whtAmount}
                    onChange={(event) => setWhtAmount(event.target.value)}
                  />
                </Field>
              </div>
            ) : null}
            {whtDoc && invoiceDoc ? (
              <Field label="หัก ณ ที่จ่าย (บาท)">
                <TextInput
                  className="num"
                  inputMode="decimal"
                  value={whtAmount}
                  onChange={(event) => setWhtAmount(event.target.value)}
                />
              </Field>
            ) : null}
            {billingDoc ? (
              <>
                <div className="space-y-2 border-t border-[var(--line)] pt-3">
                  <p className="text-sm text-ink">ใบแจ้งหนี้ที่นำมารวม</p>
                  {billingIncludedInvoices.map((row, index) => (
                    <div
                      key={`${row.docNumber}-${index}`}
                      className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]"
                    >
                      <TextInput
                        placeholder="เลขที่"
                        value={row.docNumber}
                        onChange={(event) => {
                          const next = [...billingIncludedInvoices];
                          next[index] = { ...row, docNumber: event.target.value };
                          setBillingIncludedInvoices(next);
                        }}
                      />
                      <ThaiDateInput
                        value={row.docDate}
                        onChange={(value) => {
                          const next = [...billingIncludedInvoices];
                          next[index] = { ...row, docDate: value };
                          setBillingIncludedInvoices(next);
                        }}
                      />
                      <TextInput
                        className="num"
                        inputMode="decimal"
                        placeholder="ยอดเงิน"
                        value={row.amount}
                        onChange={(event) => {
                          const next = [...billingIncludedInvoices];
                          next[index] = { ...row, amount: event.target.value };
                          setBillingIncludedInvoices(next);
                        }}
                      />
                      <Button
                        type="button"
                        variant="cancel"
                        className="min-h-11"
                        onClick={() =>
                          setBillingIncludedInvoices(billingIncludedInvoices.filter((_, i) => i !== index))
                        }
                      >
                        ลบ
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="cancel"
                    className="min-h-11"
                    onClick={() =>
                      setBillingIncludedInvoices([
                        ...billingIncludedInvoices,
                        { docNumber: "", docDate: "", amount: "" },
                      ])
                    }
                  >
                    เพิ่มใบแจ้งหนี้
                  </Button>
                </div>
                <div className="grid grid-cols-1 gap-x-2.5 gap-y-2 sm:grid-cols-2 sm:gap-x-3">
                  <Field label="เงื่อนไขเครดิต">
                    <TextInput
                      value={creditTerms}
                      placeholder="เช่น เครดิต 30 วันนับจากวันวางบิล"
                      onChange={(event) => setCreditTerms(event.target.value)}
                    />
                  </Field>
                  <Field label="วันนัดรับเช็ค">
                    <ThaiDateInput value={checkPickupDate} onChange={setCheckPickupDate} />
                  </Field>
                  <Field label="หัก ณ ที่จ่าย (บาท)">
                    <TextInput
                      className="num"
                      inputMode="decimal"
                      value={whtAmount}
                      onChange={(event) => setWhtAmount(event.target.value)}
                    />
                  </Field>
                  <Field label="วันที่ผู้รับวางบิลรับเอกสาร">
                    <ThaiDateInput value={billingReceivedDate} onChange={setBillingReceivedDate} />
                  </Field>
                </div>
              </>
            ) : null}
            {quoteDoc ? (
              <>
                <Field label="เรื่อง / ชื่อโครงการ">
                  <TextInput value={projectTitle} onChange={(event) => setProjectTitle(event.target.value)} />
                </Field>
                <div className="grid grid-cols-1 gap-x-2.5 gap-y-2 sm:grid-cols-2 sm:gap-x-3">
                  <Field label="ยืนราคา">
                    <TextInput value={quoteValidityText} onChange={(event) => setQuoteValidityText(event.target.value)} />
                  </Field>
                  <Field label="มัดจำ">
                    <TextInput value={quoteDepositTerms} onChange={(event) => setQuoteDepositTerms(event.target.value)} />
                  </Field>
                </div>
                <Field label="ขอบเขตงาน">
                  <textarea
                    className={`${sheetSuggestAreaClass} min-h-0 resize-y leading-relaxed`}
                    rows={2}
                    value={quoteWorkScope}
                    onChange={(event) => setQuoteWorkScope(event.target.value)}
                  />
                </Field>
              </>
            ) : null}
            <Field label="หมายเหตุ" htmlFor="po-remarks">
              <textarea
                id="po-remarks"
                name="document_remarks"
                autoComplete="off"
                className={`${sheetSuggestAreaClass} min-h-0 resize-y leading-relaxed`}
                rows={Math.min(6, Math.max(2, remarks.split("\n").length))}
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
              />
            </Field>
            {signatureSlots ? (
              <div className="border-t border-[var(--line)] pt-3">
                <p className="border-b border-[var(--line)] pb-2 text-sm text-ink">ชื่อและลายเซ็นต์</p>
                <div
                  className="po-signature-slot-grid grid grid-cols-1 gap-3 pt-3 lg:grid-cols-3 lg:items-start"
                >
                  {signatureSlots.map((slot, index) => (
                    <PoDocSignatureSlot
                      key={index}
                      slot={slot}
                      disabled={busy !== ""}
                      isCompanySlot={index === modeConfig.companySignatureIndex}
                      onPatch={(partial) => patchSignatureSlot(index, partial)}
                      onNote={setNote}
                    />
                  ))}
                </div>
              </div>
            ) : null}
            {launch?.driveFileId ? (
              <p className="text-xs text-muted">ย้ายไฟล์ใบเสนอราคาไปโฟลเดอร์ใบเสนอราคาซัพพลายเออร์และผูกเป็นไฟล์แนบ</p>
            ) : null}
          </div>
          <div className="po-editor-section flex w-full min-w-0 flex-col">
            <div className="po-editor-section__head">
              <SectionHead icon={UiIcons.suppliers} title={modeConfig.partySectionTitle} />
            </div>
            <Field label="ชื่อองค์กร" htmlFor="po-seller-name">
              <SheetSuggest
                inputId="po-seller-name"
                inputName={customerParty ? "customer_organization" : "vendor_organization"}
                autoComplete="off"
                comboboxCaret
                value={sellerName}
                options={partyOptions}
                onChange={setSellerName}
                onPick={(party) => applyCatalogParty(party, true)}
                onBlur={() => syncPartyFieldsFromSheet(true)}
                optionDetail={(party) =>
                  [party.taxId, party.phone, party.email].filter((part) => part?.trim()).join(" · ")
                }
              />
            </Field>
            <Field label="ที่อยู่" htmlFor="po-seller-address">
              <textarea
                id="po-seller-address"
                name={customerParty ? "customer_street_address" : "vendor_street_address"}
                autoComplete="street-address"
                className={`${sheetSuggestAreaClass} min-h-0 resize-none leading-relaxed`}
                rows={Math.min(8, Math.max(2, sellerAddress.split("\n").reduce((count, line) => count + Math.max(1, Math.ceil(line.length / 32)), 0)))}
                value={sellerAddress}
                onChange={(event) => setSellerAddress(event.target.value)}
              />
            </Field>
            <div className="grid grid-cols-1 gap-x-2.5 gap-y-2 sm:grid-cols-2 sm:gap-x-3">
              <Field label="เลขประจำตัวผู้เสียภาษี">
                <TextInput value={sellerTaxId} onChange={(event) => setSellerTaxId(event.target.value)} />
              </Field>
              <Field label="โทรศัพท์">
                <TextInput
                  value={sellerPhone}
                  inputMode="tel"
                  onChange={(event) => setSellerPhone(formatThaiPhone(event.target.value))}
                />
              </Field>
              <Field label="โทรศัพท์ (สำรอง)">
                <TextInput
                  value={sellerMobile}
                  inputMode="tel"
                  onChange={(event) => setSellerMobile(formatThaiPhone(event.target.value))}
                />
              </Field>
              <Field label="อีเมล" htmlFor="po-seller-email">
                <TextInput
                  id="po-seller-email"
                  name={customerParty ? "customer_email" : "vendor_email"}
                  autoComplete="email"
                  inputMode="email"
                  value={sellerEmail}
                  onChange={(event) => setSellerEmail(event.target.value.replace(/[\r\n]+/g, " ").trimStart())}
                />
              </Field>
            </div>
            <Field label={customerParty ? "ผู้ประสานลูกค้า" : "ผู้ติดต่อ"} htmlFor="po-seller-contact">
              <TextInput
                id="po-seller-contact"
                name="vendor_contact_name"
                autoComplete="name"
                value={sellerContact}
                onChange={(event) => setSellerContact(event.target.value.replace(/[\r\n]+/g, " "))}
                onBlur={() => setSellerContact((value) => contactPersonOnly(value))}
              />
            </Field>
          </div>
          <div className="po-editor-section po-editor-lines flex min-h-0 w-full min-w-0 flex-col min-h-[min(32dvh,14rem)] lg:min-h-[min(40dvh,22rem)]">
            <div className="po-editor-section__head">
              <SectionHead icon={UiIcons.chart} title="รายการสินค้า" />
            </div>
            {!launch?.lockLines ? (
              <Field label="ค้นหาสินค้า">
                <SheetSuggest
                  value={itemPickerQuery}
                  options={items}
                  groups={itemGroups}
                  optionKey={(item) => `${item.supplierId}:${item.name}`}
                  optionDetail={(item) =>
                    [item.spec, item.sku, item.supplierName, item.unit, item.unitPrice].filter(Boolean).join(" · ")
                  }
                  onChange={setItemPickerQuery}
                  onPick={addCatalogItem}
                />
                {itemPickerQuery.trim() ? (
                  <Button type="button" variant="quiet" className="mt-1.5 min-h-10 w-full text-sm" onClick={addManualItem}>
                    เพิ่ม {itemPickerQuery.trim()} (ไม่มีในรายการ)
                  </Button>
                ) : null}
              </Field>
            ) : null}
            <div className="flex min-h-0 flex-1 flex-col">
              <ul className="po-editor-line-list min-h-0 flex-1 [&_input.po-line-metric-input]:!h-[1.125rem] [&_input.po-line-metric-input]:!min-h-0 [&_input.po-line-metric-input]:!text-[0.6875rem] [&_input.po-line-metric-input]:!leading-none">
                {lines.map((line, index) => (
                  <PoLineEditorRow
                    key={line.id}
                    line={line}
                    index={index}
                    taxLineMeta={taxInvoiceDoc}
                    deliveryNote={deliveryDoc}
                    onPatch={(partial) => patchLine(line.id, partial)}
                    onRemove={() => setConfirmRemoveLineId(line.id)}
                    onStepQty={(delta) => stepLineQty(line.id, delta)}
                  />
                ))}
              </ul>
              <div className="mt-auto flex w-full shrink-0 flex-wrap items-center justify-end gap-2 pt-2">
                {lines.length > 0 && docFields.linePricing ? (
                  <PoGrandTotalReadout total={formatBaht(orderTotals.net)} />
                ) : null}
                {docFields.includeVatToggle ? (
                  <button
                    type="button"
                    aria-pressed={includeVat}
                    className={`spring min-h-10 shrink-0 rounded-xl px-3 text-sm ${
                      includeVat
                        ? "glass-chip tone-surface tone-surface--positive text-emerald"
                        : `glass-chip tone-surface tone-surface--neutral text-muted ${focusRing}`
                    }`}
                    onClick={() => setIncludeVat((on) => !on)}
                  >
                    +vat
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
        </div>
        <footer className="po-editor-footer mt-3 flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--line)] pt-3 pb-1">
          {launch.referenceDocs && launch.referenceDocs.length > 0 ? (
            <PoReferenceDocumentsButton
              docs={launch.referenceDocs}
              preferredDocId={launch.queueId}
              disabled={busy !== ""}
            />
          ) : null}
          <Button
            type="button"
            variant="quiet"
            className="min-h-10 min-w-[8.5rem] rounded-2xl px-3 text-sm"
            disabled={!previewUrl || busy !== ""}
            onClick={() => setPreviewOpen(true)}
          >
            แสดงตัวอย่าง
          </Button>
          <Button
            type="button"
            variant="confirm"
            className="min-h-10 min-w-[8.5rem] rounded-2xl px-3 text-sm"
            disabled={busy !== "" || !company}
            onClick={() => (canPlaceOrder ? tryPlaceOrder() : tryCreateDocument())}
          >
            {busy !== "" ? `กำลังสร้าง${modeConfig.title}…` : `สร้าง${modeConfig.title}`}
          </Button>
        </footer>
      </div>
  );

  return (
    <>
    {embedInHostOverlay ? (
      editorShell
    ) : (
      <DismissibleOverlay
        open
        onDismiss={() => {
          if (!busy && !previewOpen && !orderProgressOpen) onClose();
        }}
        contentClassName="mx-auto w-full max-w-[min(82rem,calc(100%-0.5rem))]"
      >
        {editorShell}
      </DismissibleOverlay>
    )}
    <DismissibleOverlay
      open={previewOpen}
      onDismiss={() => setPreviewOpen(false)}
      zIndexClass="z-[120]"
      contentClassName="mx-auto h-[min(92dvh,56rem)] w-full max-w-[min(52rem,calc(100%-2.5rem))]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`ตัวอย่าง${modeConfig.title}`}
        className="glass-card flex h-full flex-col overflow-hidden rounded-3xl p-3"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <h2 className="doc-lightbox-header-title font-normal">ตัวอย่าง{modeConfig.title}</h2>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="quiet"
              className="min-h-11"
              disabled={!previewUrl}
              onClick={() => {
                const link = document.createElement("a");
                link.href = previewUrl;
                link.download = issuedDocPdfFileName(number);
                link.click();
              }}
            >
              ดาวน์โหลด PDF
            </Button>
            <Button type="button" variant="cancel" className="min-h-11" onClick={() => setPreviewOpen(false)}>
              ปิด
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
          {previewUrl ? (
            <iframe
              title={`ตัวอย่าง${modeConfig.title}`}
              src={`${previewUrl}#toolbar=1&navpanes=0&scrollbar=1&zoom=80`}
              className="h-full min-h-[70dvh] w-full"
            />
          ) : (
            <p className="p-4 text-sm text-muted">กำลังจัดหน้า</p>
          )}
        </div>
      </div>
    </DismissibleOverlay>
    <OperationProgressDialog
      open={orderProgressOpen}
      title={orderProgressTitle}
      percent={orderProgressPercent}
      step={orderProgressStep}
      reversing={orderProgressReversing}
      onCancel={orderProgressReversing ? undefined : cancelOrderProgress}
    />
    <ConfirmDialog
      open={confirmRemoveLineId != null}
      onDismiss={() => setConfirmRemoveLineId(null)}
      title="ลบแถวนี้?"
      confirmLabel="ลบ"
      onConfirm={() => {
        if (confirmRemoveLineId) {
          setLines((current) => current.filter((row) => row.id !== confirmRemoveLineId));
        }
        setConfirmRemoveLineId(null);
      }}
    />
    <ConfirmDialog
      open={confirmCreateOpen}
      onDismiss={() => setConfirmCreateOpen(false)}
      title={`สร้าง${modeConfig.title}?`}
      description={
        <div className="w-full space-y-2 text-start text-sm">
          <p className="text-ink">
            {modeConfig.title} {number.trim()}
          </p>
          {sellerName.trim() ? (
            <p className="text-muted">
              {modeConfig.partySectionTitle} {sellerName.trim()}
            </p>
          ) : null}
          <SyncTargetSummary sheetName={createConfirmSheetLabel} showFolder={false}>
            <p className="text-muted">{createConfirmLineCount} รายการ · บันทึกใน {DATABASE_SHEET_TITLE} ด้วย</p>
          </SyncTargetSummary>
          <fieldset className="space-y-2">
            <legend className="text-ink">ที่เก็บ{issuedDocKindLabel(modeConfig.issuedDocKind)}</legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["auto", "อัตโนมัติ"],
                  ["manual", "เลือกเอง"],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="glass-chip flex min-h-11 items-center gap-2 rounded-2xl px-3 text-ink">
                  <input
                    type="radio"
                    name="issued-save-target"
                    checked={createSaveMode === value}
                    onChange={() => setCreateSaveMode(value)}
                  />
                  {label}
                </label>
              ))}
            </div>
            {createSaveMode === "auto" ? (
              <p className="text-muted">
                โฟลเดอร์{issuedKindDriveFolderTitle(modeConfig.issuedDocKind)} และชีต
                {issuedKindSpreadsheetTitle(modeConfig.issuedDocKind)}
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-muted">ใช้กับ{issuedDocKindLabel(modeConfig.issuedDocKind)}นี้ครั้งเดียว</p>
                {folders.length === 0 ? (
                  <p className="text-muted">ยังไม่มีโฟลเดอร์ใน Drive</p>
                ) : (
                  <GlassSelect
                    aria-label="โฟลเดอร์"
                    value={manualFolderId}
                    placeholder="โฟลเดอร์"
                    options={folders.map((folder) => ({ value: folder.id, label: folder.name }))}
                    onChange={setManualFolderId}
                  />
                )}
                {linkedSheetOptions.length === 0 ? (
                  <p className="text-muted">ยังไม่มีชีตที่เชื่อม</p>
                ) : (
                  <GlassSelect
                    aria-label="ชีต"
                    value={manualSheetId}
                    placeholder="ชีต"
                    options={linkedSheetOptions}
                    onChange={setManualSheetId}
                  />
                )}
              </div>
            )}
          </fieldset>
        </div>
      }
      descriptionClassName="w-full max-w-none"
      wide
      confirmLabel={`สร้าง${modeConfig.title}`}
      tone="neutral"
      intent="save"
      pending={busy === "create"}
      confirmDisabled={
        busy !== "" ||
        (createSaveMode === "manual" &&
          (!manualFolderId || !manualSheetId || folders.length === 0 || linkedSheetOptions.length === 0))
      }
      onConfirm={() =>
        void createDocument(app.spreadsheetId, {
          mode: createSaveMode,
          folderId: manualFolderId,
          sheetId: manualSheetId,
        })
      }
    />
    <SheetBootstrapConfirm
      open={sheetBootstrapOpen}
      pending={sheetBootstrapPending}
      nextStepDescription={sheetBootstrapHint}
      onDismiss={() => {
        if (!sheetBootstrapPending) {
          setSheetBootstrapOpen(false);
          setSheetBootstrapAction(null);
        }
      }}
      onConfirm={() => void confirmBootstrapSpreadsheet()}
    />
    </>
  );
}

function salesDocFormKey(mode: SalesDocEditorMode, launch: PoLaunch): string {
  return `${mode}:${launch.docDate}:${launch.sellerName}:${launch.lines.map((line) => line.id).join(",")}`;
}

/** Single mount path for PO, PQT, ใบกำกับ, ใบส่งของ, ใบแจ้งหนี้, ใบวางบิล, ใบเสร็จ — perf + overlay host props shared. */
export function SalesDocEditor({
  mode,
  launch,
  onClose,
  onOrdered,
  ...hostProps
}: {
  mode: SalesDocEditorMode;
  launch: PoLaunch;
  onClose: () => void;
  onOrdered?: () => void;
} & IssuedDocEditorHostProps) {
  return (
    <PoForm
      key={salesDocFormKey(mode, launch)}
      mode={mode}
      launch={launch}
      onClose={onClose}
      onOrdered={onOrdered}
      {...hostProps}
    />
  );
}

export function PoEditor({
  launch,
  onClose,
  onOrdered,
  ...hostProps
}: {
  launch: PoLaunch | null;
  onClose: () => void;
  onOrdered?: () => void;
} & IssuedDocEditorHostProps) {
  if (!launch) return null;
  return (
    <SalesDocEditor mode="po" launch={launch} onClose={onClose} onOrdered={onOrdered} {...hostProps} />
  );
}

export function QuoteEditor({
  launch,
  onClose,
  ...hostProps
}: {
  launch: PoLaunch | null;
  onClose: () => void;
} & IssuedDocEditorHostProps) {
  if (!launch) return null;
  return <SalesDocEditor mode="quote" launch={launch} onClose={onClose} {...hostProps} />;
}

function salesBillingEditor(
  mode: SalesDocEditorMode,
  launch: PoLaunch | null,
  onClose: () => void,
  hostProps: IssuedDocEditorHostProps,
) {
  if (!launch) return null;
  return <SalesDocEditor mode={mode} launch={launch} onClose={onClose} {...hostProps} />;
}

export function TaxInvoiceEditor(
  props: { launch: PoLaunch | null; onClose: () => void } & IssuedDocEditorHostProps,
) {
  const { launch, onClose, ...hostProps } = props;
  return salesBillingEditor("tax-invoice", launch, onClose, hostProps);
}

export function DeliveryNoteEditor(
  props: { launch: PoLaunch | null; onClose: () => void } & IssuedDocEditorHostProps,
) {
  const { launch, onClose, ...hostProps } = props;
  return salesBillingEditor("delivery-note", launch, onClose, hostProps);
}

export function InvoiceEditor(
  props: { launch: PoLaunch | null; onClose: () => void } & IssuedDocEditorHostProps,
) {
  const { launch, onClose, ...hostProps } = props;
  return salesBillingEditor("invoice", launch, onClose, hostProps);
}

export function BillingNoteEditor(
  props: { launch: PoLaunch | null; onClose: () => void } & IssuedDocEditorHostProps,
) {
  const { launch, onClose, ...hostProps } = props;
  return salesBillingEditor("billing", launch, onClose, hostProps);
}

export function ReceiptEditor(
  props: { launch: PoLaunch | null; onClose: () => void } & IssuedDocEditorHostProps,
) {
  const { launch, onClose, ...hostProps } = props;
  return salesBillingEditor("receipt", launch, onClose, hostProps);
}
