"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type RefObject,
} from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { GlassHint } from "@/components/glass-hint";
import { GlassHintIconButton, QtyStepper, TextInput, ThaiDateInput, Field, focusRing } from "@/components/ui";
import { poLineAmount, poLineNameAndDetail, qtyLabel } from "@/lib/po/po-launch-line";
import { formatQuickCompareFieldInput } from "@/lib/quick-compare";
import { formatBaht } from "@/utils/format";
import type { PoLaunchLine } from "@/lib/po/types";
import type { SignatureSlotEditorDraft } from "@/lib/po/signature-slots";

const poLineShell =
  "rounded-xl border border-[var(--line)] bg-[var(--glass-fill-subtle)] shadow-[0_1px_2px_rgba(58,82,120,0.08)]";
const poLineText = "text-[0.6875rem] font-normal leading-[1.125rem]";
const poLineTitleText = "text-sm font-normal leading-snug";
const poLineMetricRow = "inline-flex h-[1.125rem] items-center";
const poLineMetricLabelClass = `${poLineText} shrink-0 font-[var(--font-sarabun)] text-muted`;
const poLineMetricShell = `${poLineShell} inline-flex min-h-8 w-fit max-w-full shrink-0 items-center gap-1.5 overflow-visible px-2 py-1`;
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

function isZeroMoneyField(value: string): boolean {
  const stripped = value.replace(/,/g, "").trim();
  if (!stripped) return true;
  const n = Number.parseFloat(stripped);
  return Number.isFinite(n) && n === 0;
}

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
  const displayValue = numeric && !focused ? formatBaht(stripped || "0") : value;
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
          onFocus={(event) => {
            setFocused(true);
            if (numeric && isZeroMoneyField(value)) {
              onChange("");
            }
            const input = event.currentTarget;
            requestAnimationFrame(() => input.select());
          }}
          onBlur={() => {
            setFocused(false);
            if (!numeric) return;
            onChange(formatBaht(stripped || "0"));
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
      <span className={`${poLineMetricRow} ${poLineText} num shrink-0 whitespace-nowrap text-ink tabular-nums`}>
        {total}
      </span>
    </div>
  );
}

export function PoBillDiscountChip({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <PoLineMetricInput
      label="ส่วนลดท้ายบิล"
      value={value}
      inputMode="decimal"
      numeric
      numericFull
      onChange={onChange}
    />
  );
}

export function PoGrandTotalReadout({ total }: { total: string }) {
  return (
    <div className={poLineMetricReadoutShell} title={`ยอดรวมทั้งหมด ${total}`}>
      <span
        className={`${poLineGrandTotalRow} ${poLineGrandTotalText} shrink-0 font-[var(--font-sarabun)] text-muted`}
      >
        ยอดรวมทั้งหมด
      </span>
      <span className={`${poLineGrandTotalRow} ${poLineGrandTotalText} num shrink-0 whitespace-nowrap text-ink tabular-nums`}>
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

export function PoLineEditorRow({
  line,
  index,
  onPatch,
  onRemove,
  onStepQty,
  taxLineMeta,
  deliveryNote,
  showLineDiscount,
}: {
  line: PoLaunchLine;
  index: number;
  onPatch: (partial: Partial<PoLaunchLine>) => void;
  onRemove: () => void;
  onStepQty: (delta: number) => void;
  taxLineMeta?: boolean;
  deliveryNote?: boolean;
  showLineDiscount?: boolean;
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
      <GlassHint
        hint="ลบรายการ"
        wrapperClassName="col-start-4 row-start-1 shrink-0 self-start pt-0.5"
      >
        <button
          type="button"
          className={`glass-btn glass-btn-danger flex size-[1.375rem] shrink-0 items-center justify-center rounded-md touch-manipulation ${focusRing}`}
          aria-label={`ลบ ${line.description || `รายการ ${index + 1}`}`}
          onClick={onRemove}
        >
          <DeleteTrashGlyph size={13} />
        </button>
      </GlassHint>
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
          <>
            <PoLineMetricInput
              label="ราคา"
              labelTitle="ราคา/หน่วย"
              value={line.unitPrice}
              inputMode="decimal"
              numeric
              numericFull
              onChange={(unitPrice) => onPatch({ unitPrice })}
            />
            {showLineDiscount ? (
              <PoLineMetricInput
                label="ส่วนลด"
                labelTitle="ส่วนลดรายการ"
                value={line.discount}
                inputMode="decimal"
                numeric
                numericFull
                onChange={(discount) => onPatch({ discount })}
              />
            ) : null}
          </>
        )}
      </div>
      <div className="col-start-3 row-start-2 flex shrink-0 justify-center self-center pt-0.5 pb-0.5">
        {deliveryNote ? null : <PoLineTotalReadout total={formatBaht(poLineAmount(line))} />}
      </div>
    </li>
  );
}

function useInputOverflows(text: string, inputRef: RefObject<HTMLInputElement | null>) {
  const [overflows, setOverflows] = useState(false);
  const measure = useCallback(() => {
    const el = inputRef.current;
    const full = text.trim();
    if (!el || !full) {
      setOverflows(false);
      return;
    }
    setOverflows(el.scrollWidth > el.clientWidth + 1);
  }, [inputRef, text]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(el);
    return () => observer.disconnect();
  }, [inputRef, measure]);

  return overflows;
}

function OverflowGlassTextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const value = String(props.value ?? "");
  const overflows = useInputOverflows(value, inputRef);
  const hint = value.trim();
  return (
    <GlassHint hint={hint} showHint={overflows && Boolean(hint)} wrapperClassName="block w-full min-w-0">
      <TextInput
        {...props}
        ref={inputRef}
        className={`truncate ${props.className ?? ""}`}
      />
    </GlassHint>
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

export function PoDocSignatureSlot({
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
      <OverflowGlassTextInput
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
              inputClassName="!w-[6.25rem] !min-w-[6.25rem] !max-w-none shrink-0 !px-1"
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
          <DeleteTrashGlyph size={18} />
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