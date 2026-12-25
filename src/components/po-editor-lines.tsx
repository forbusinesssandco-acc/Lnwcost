"use client";

import { useEffect, useRef, useState, type ChangeEvent, type InputHTMLAttributes } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { GlassHint, useTextOverflow } from "@/components/glass-hint";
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
  const inputRef = useRef<HTMLInputElement>(null);
  const valueOverflows = useTextOverflow(inputRef, displayValue.trim());
  return (
    <label className={`${poLineMetricShell} cursor-text`}>
      <span className={poLineMetricCell}>
        <span className={poLineMetricLabelInner}>{label}</span>
      </span>
      <span className={poLineMetricCell}>
        <GlassHint
          hint={displayValue.trim()}
          showHint={valueOverflows && Boolean(displayValue.trim())}
          wrapperClassName="grid h-[1.125rem] w-full min-w-0 place-items-center"
        >
        <input
          ref={inputRef}
          type="text"
          aria-label={hint}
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
        </GlassHint>
      </span>
    </label>
  );
}

function PoLineTotalReadout({ total }: { total: string }) {
  return (
    <GlassHint hint={`รวม ${total}`} wrapperClassName={poLineMetricReadoutShell}>
      <span className={`${poLineMetricRow} ${poLineMetricLabelClass}`}>รวม</span>
      <span className={`${poLineMetricRow} ${poLineText} num shrink-0 whitespace-nowrap text-ink tabular-nums`}>
        {total}
      </span>
    </GlassHint>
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

export function PoBillDiscountReadout({ amount }: { amount: string }) {
  return (
    <GlassHint hint={`ส่วนลด ${amount}`} wrapperClassName={poLineMetricReadoutShell}>
      <span className={`${poLineGrandTotalRow} ${poLineGrandTotalText} shrink-0 font-[var(--font-sarabun)] text-muted`}>
        ส่วนลด
      </span>
      <span className={`${poLineGrandTotalRow} ${poLineGrandTotalText} num shrink-0 whitespace-nowrap text-ink tabular-nums`}>
        {amount}
      </span>
    </GlassHint>
  );
}

export function PoGrandTotalReadout({ total }: { total: string }) {
  return (
    <GlassHint hint={`ยอดรวมทั้งหมด ${total}`} wrapperClassName={poLineMetricReadoutShell}>
      <span
        className={`${poLineGrandTotalRow} ${poLineGrandTotalText} shrink-0 font-[var(--font-sarabun)] text-muted`}
      >
        ยอดรวมทั้งหมด
      </span>
      <span className={`${poLineGrandTotalRow} ${poLineGrandTotalText} num shrink-0 whitespace-nowrap text-ink tabular-nums`}>
        {total}
      </span>
    </GlassHint>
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

function OverflowGlassTextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <TextInput {...props} className={`truncate ${props.className ?? ""}`.trim()} />;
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
  slotIndex,
  slot,
  disabled,
  userSignatureEditable,
  onPatch,
  onNote,
}: {
  slotIndex: number;
  slot: SignatureSlotEditorDraft;
  disabled: boolean;
  userSignatureEditable: boolean;
  onPatch: (partial: Partial<SignatureSlotEditorDraft>) => void;
  onNote: (message: string) => void;
}) {
  const signedDateInputId = `po-sig-signed-date-${slotIndex}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const canEditSignature = userSignatureEditable && !disabled;
  useEffect(() => {
    if (!slot.signature) {
      queueMicrotask(() => setPreviewUrl(""));
      return;
    }
    const next = URL.createObjectURL(slot.signature);
    queueMicrotask(() => setPreviewUrl(next));
    return () => URL.revokeObjectURL(next);
  }, [slot.signature]);

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    if (!canEditSignature) return;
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
      <div
        className={userSignatureEditable ? undefined : "invisible pointer-events-none select-none"}
        aria-hidden={userSignatureEditable ? undefined : true}
      >
        <div className="block">
          <div className="mb-1.5 flex min-w-0 items-center gap-1.5">
            <label htmlFor={signedDateInputId} className="shrink-0 text-sm leading-none text-ink">
              วันลงนาม
            </label>
            <GlassHintIconButton
              hint="ล้างวันที่"
              ariaLabel="ล้างวันที่ลงนาม"
              wrapperClassName="inline-flex shrink-0"
              className="!size-3.5 !min-h-3.5 !min-w-3.5 !max-h-3.5 !max-w-3.5 shrink-0 !rounded !p-0"
              disabled={!userSignatureEditable || disabled || !slot.signedDate.trim()}
              onClick={() => onPatch({ signedDate: "" })}
            >
              <LucideGlyph icon={UiIcons.eraser} size={14} />
            </GlassHintIconButton>
          </div>
          <ThaiDateInput
            id={signedDateInputId}
            value={userSignatureEditable ? slot.signedDate : ""}
            disabled={disabled || !userSignatureEditable}
            compact
            displaySeparator="/"
            className="w-fit max-w-[6.25rem]"
            inputClassName="!w-[6.25rem] !min-w-[6.25rem] !max-w-none shrink-0 !px-1"
            onChange={(signedDate) => {
              if (userSignatureEditable) onPatch({ signedDate });
            }}
          />
        </div>
      </div>
      <span className="text-sm text-ink">ลายเซ็น</span>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        disabled={!canEditSignature}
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
          hint={canEditSignature ? "เลือกไฟล์" : "อัปโหลดได้เฉพาะลายเซ็นของบริษัทเรา"}
          ariaLabel="เลือกไฟล์ลายเซ็น"
          className="!size-9 shrink-0"
          disabled={!canEditSignature}
          onClick={() => {
            if (canEditSignature) inputRef.current?.click();
          }}
        >
          <LucideGlyph icon={UiIcons.attachFile} size={18} />
        </GlassHintIconButton>
        <GlassHintIconButton
          hint="ลบรูป"
          ariaLabel="ลบรูปลายเซ็น"
          className="!size-9 shrink-0"
          disabled={!canEditSignature || !slot.signature}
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