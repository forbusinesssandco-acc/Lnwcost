"use client";

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, Ref } from "react";
import { forwardRef, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ThaiCalendarPopover } from "@/components/thai-date-picker";
import { formatDisplayDate, normalizeFlexibleDate } from "@/lib/dates";
import { formatBaht, formatQtyAmount, formatQtyFieldInput, parseQtyNumber } from "@/utils/format";
import { createPortal, flushSync } from "react-dom";
import { FixedPopoverMotion } from "@/components/popover-motion";
import Link from "next/link";
import { ChevronEnd, DismissCloseGlyph, LucideGlyph, NavRouteIcon, UiIcons, type LucideIcon } from "@/components/icons";
import { GlassHint, useTextOverflow } from "@/components/glass-hint";
import { focusRing } from "@/components/ui-surface";

export {
  BentoTile,
  Card,
  EmptyState,
  IconActionButton,
  SectionHead,
  focusRing,
  operateRecordListClass,
  operateRecordRowClass,
} from "@/components/ui-surface";

/** Shared compact glass chip for EditableGroupNameInput (home import + quick compare). */
export function editableGroupNameFieldClass(editing: boolean) {
  return `glass-chip rounded-xl text-sm outline-none ${
    editing ? "lnw-editable-group-name--editing focus:border-emerald/35 focus:ring-2 focus:ring-emerald/12" : ""
  } ${focusRing}`;
}

const focus = focusRing;

const glassIconBtnClass = `glass-btn glass-btn-quiet spring flex size-11 items-center justify-center rounded-2xl touch-manipulation disabled:opacity-40 ${focusRing}`;

/** ปุ่มไอคอน glass พร้อมป้ายคำอธิบายเมื่อโฮเวอร์ (เดสก์ท็อป) */
export function GlassHintIconButton({
  hint,
  ariaLabel,
  hintClassName = "",
  wrapperClassName = "",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  hint: string;
  ariaLabel: string;
  hintClassName?: string;
  wrapperClassName?: string;
  children: ReactNode;
}) {
  return (
    <GlassHint hint={hint} hintClassName={hintClassName} wrapperClassName={wrapperClassName}>
      <button type="button" aria-label={ariaLabel} className={`${glassIconBtnClass} ${className}`} {...props}>
        <span className="glass-btn-label pointer-events-none inline-flex items-center justify-center [&_svg]:pointer-events-none">
          {children}
        </span>
      </button>
    </GlassHint>
  );
}

/** ปิดโอเวอร์เลย์ / แผง — ไอคอน X สีแดง (ไม่ใช้ข้อความ «ปิด») */
export function OverlayCloseIconButton({
  hint = "ปิด",
  ariaLabel = "ปิด",
  size = 20,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  hint?: string;
  ariaLabel?: string;
  size?: number;
}) {
  return (
    <GlassHintIconButton hint={hint} ariaLabel={ariaLabel} className={className} {...props}>
      <DismissCloseGlyph size={size} />
    </GlassHintIconButton>
  );
}

export function GlassSwitch({
  checked,
  onChange,
  className = "",
  disabled,
  "aria-labelledby": ariaLabelledby,
  "aria-label": ariaLabel,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
  disabled?: boolean;
  "aria-labelledby"?: string;
  "aria-label"?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={ariaLabelledby}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`relative inline-flex h-[1.875rem] w-[3.25rem] shrink-0 cursor-pointer items-center rounded-full border p-0.5 touch-manipulation transition-[background-color,border-color] disabled:cursor-not-allowed disabled:opacity-45 spring ${focusRing} ${
        checked
          ? "border-[var(--ok)] bg-[var(--tone-positive-bg)]"
          : "border-[var(--line)] bg-[var(--glass-fill-subtle)]"
      } ${className}`}
      onClick={() => onChange(!checked)}
    >
      <span
        aria-hidden
        className={`block size-6 rounded-full bg-white shadow-[0_2px_8px_rgba(58,82,120,0.16)] transition-transform motion-reduce:transition-none ${
          checked ? "translate-x-[1.375rem]" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export function Button({
  variant = "primary",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  /** cancel = ยกเลิก — ข้อความสีเข้ม (--color-foreground); ใช้เฉพาะข้อความยกเลิก/ปิดงาน ไม่ใช่กลับแก้ไขหรือเพิ่มแถว */
  variant?: "primary" | "quiet" | "danger" | "confirm" | "cancel";
}) {
  const styles = {
    primary: "glass-btn glass-btn-emphasis",
    quiet: "glass-btn glass-btn-quiet",
    danger: "glass-btn glass-btn-quiet glass-btn-danger",
    confirm: "glass-btn glass-btn-quiet glass-btn-confirm",
    cancel: "glass-btn glass-btn-quiet glass-btn-cancel",
  }[variant];
  return (
    <button
      className={`spring min-h-12 rounded-[1.25rem] px-4 touch-manipulation disabled:opacity-45 disabled:transform-none ${styles} ${focus} ${className}`}
      {...props}
    >
      <span className="glass-btn-label inline-flex items-center justify-center gap-2">{children}</span>
    </button>
  );
}

/** Inline field validation copy — one size app-wide (`--lnw-field-inline-error-size`). */
export function FieldInlineError({
  id,
  children,
  className = "",
  align = "start",
}: {
  id?: string;
  children?: ReactNode;
  className?: string;
  align?: "start" | "center";
}) {
  if (children == null || children === "") return null;
  return (
    <p
      id={id}
      aria-live="polite"
      className={`lnw-field-inline-error ${align === "center" ? "text-center" : ""} ${className}`.trim()}
    >
      {children}
    </p>
  );
}

export function Field({
  label,
  children,
  htmlFor,
  error,
  errorId,
}: {
  label: string;
  children: ReactNode;
  /** Pair label with control `id` (WCAG); avoids wrong focus/autofill when several fields look alike */
  htmlFor?: string;
  /** Shown under the control; pass the same `errorId` to the control's `aria-describedby` */
  error?: string | null;
  errorId?: string;
}) {
  const body = (
    <>
      {children}
      <FieldInlineError id={errorId}>{error}</FieldInlineError>
    </>
  );
  if (htmlFor) {
    return (
      <div className="block">
        <label htmlFor={htmlFor} className="mb-1.5 block text-sm text-ink">
          {label}
        </label>
        {body}
      </div>
    );
  }
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-ink">{label}</span>
      {body}
    </label>
  );
}

function setInputRef(ref: Ref<HTMLInputElement>, el: HTMLInputElement | null) {
  if (typeof ref === "function") ref(el);
  else if (ref) ref.current = el;
}

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ title, value, className, ...props }, ref) {
    const innerRef = useRef<HTMLInputElement>(null);
    const hint =
      (typeof title === "string" ? title.trim() : "") ||
      (typeof value === "string" ? value.trim() : "");
    const overflows = useTextOverflow(innerRef, hint);
    return (
      <GlassHint hint={hint} showHint={overflows && Boolean(hint)} wrapperClassName="block w-full min-w-0">
        <input
          {...props}
          value={value}
          ref={(el) => {
            innerRef.current = el;
            setInputRef(ref, el);
          }}
          className={`lnw-text-input glass-chip w-full min-h-12 rounded-xl px-3 py-2 text-base text-ink outline-none focus:border-emerald/40 focus:ring-2 focus:ring-emerald/15 ${focusRing} ${className ?? ""}`}
        />
      </GlassHint>
    );
  },
);

const qtyStepperShell =
  "rounded-lg border border-[var(--line)] bg-[var(--glass-fill-subtle)] shadow-[0_1px_2px_rgba(58,82,120,0.08)]";

/** ปรับจำนวนด้วย +/- หรือพิมพ์เลขเอง */
export function QtyStepper({
  value,
  onChange,
  onStep,
  onBlur,
  disabled,
  minQty = 0,
  itemLabel = "รายการ",
  density = "compact",
}: {
  value: string;
  onChange: (next: string) => void;
  onStep: (delta: number) => void;
  onBlur?: () => void;
  disabled?: boolean;
  minQty?: number;
  itemLabel?: string;
  density?: "compact" | "po";
}) {
  const qty = parseQtyNumber(value);
  const atMin = qty <= minQty;
  const isPo = density === "po";
  const qtyRef = useRef<HTMLInputElement>(null);
  const qtyHint = value.trim();
  const qtyOverflows = useTextOverflow(qtyRef, qtyHint);
  return (
    <div
      className={`flex max-w-full items-center ${qtyStepperShell} ${
        isPo ? "h-[1.375rem] w-fit min-w-0 justify-between gap-px p-px" : "gap-0.5 gap-px p-0.5"
      }`}
    >
      <GlassHint hint="ลดจำนวน" wrapperClassName="shrink-0">
        <button
          type="button"
          className={`glass-btn flex shrink-0 items-center justify-center rounded-md bg-white touch-manipulation disabled:opacity-40 ${focusRing} ${
            isPo ? "size-[1.375rem]" : "size-6"
          }`}
          aria-label={`ลดจำนวน ${itemLabel}`}
          disabled={disabled || atMin}
          onClick={() => onStep(-1)}
        >
          <LucideGlyph icon={UiIcons.minus} size={isPo ? 12 : 14} className="text-ink" />
        </button>
      </GlassHint>
      <GlassHint
        hint={qtyHint}
        showHint={qtyOverflows && Boolean(qtyHint)}
        wrapperClassName={
          isPo ? "flex min-w-0 flex-1 items-center justify-center" : "relative inline-flex min-w-0 flex-1 items-center justify-center"
        }
      >
        <input
          ref={qtyRef}
          type="text"
          inputMode="decimal"
          aria-label="จำนวน"
          value={value}
          disabled={disabled}
          className={`num min-w-0 w-full px-1 text-center text-ink outline-none ${focusRing} ${
            isPo
              ? "box-border h-[1.25rem] w-7 min-w-0 max-w-[2.5rem] shrink border-0 bg-transparent px-0.5 py-0 text-[0.6875rem] leading-[1.25rem] tabular-nums focus:ring-0"
              : "h-6 min-w-[3.5rem] rounded-md bg-white text-[0.6875rem] leading-snug focus:ring-2 focus:ring-emerald/15"
          }`}
          size={isPo ? Math.max(1, value.replace(/,/g, "").length) : Math.max(4, value.replace(/,/g, "").length)}
          onChange={(event) => onChange(formatQtyFieldInput(event.target.value))}
          onBlur={() => {
            onChange(formatQtyAmount(value));
            onBlur?.();
          }}
        />
      </GlassHint>
      <GlassHint hint="เพิ่มจำนวน" wrapperClassName="shrink-0">
        <button
          type="button"
          className={`glass-btn flex shrink-0 items-center justify-center rounded-md bg-white touch-manipulation disabled:opacity-40 ${focusRing} ${
            isPo ? "size-[1.375rem]" : "size-6"
          }`}
          aria-label={`เพิ่มจำนวน ${itemLabel}`}
          disabled={disabled}
          onClick={() => onStep(1)}
        >
          <LucideGlyph icon={UiIcons.plus} size={isPo ? 12 : 14} className="text-[var(--emerald-ink)]" />
        </button>
      </GlassHint>
    </div>
  );
}

const thaiDateFieldClass = (compact: boolean) =>
  `glass-chip num max-w-full text-ink outline-none focus:border-emerald/40 focus:ring-2 focus:ring-emerald/15 ${focusRing} ${
    compact
      ? "thai-date-field--compact w-[6.85rem] rounded-md px-1.5 text-sm"
      : "lnw-text-input w-full min-h-12 rounded-xl px-3 py-2 text-base"
  }`;

const THAI_CALENDAR_WIDTH_PX = 276;
const THAI_CALENDAR_HEIGHT_PX = 308;

function thaiCalendarPosition(anchor: DOMRect): { top: number; left: number } {
  const margin = 8;
  const gap = 6;
  const spaceBelow = window.innerHeight - anchor.bottom - margin;
  const spaceAbove = anchor.top - margin;
  const openBelow = spaceBelow >= THAI_CALENDAR_HEIGHT_PX || spaceBelow >= spaceAbove;
  const top = openBelow
    ? anchor.bottom + gap
    : Math.max(margin, anchor.top - THAI_CALENDAR_HEIGHT_PX - gap);
  let left = anchor.right - THAI_CALENDAR_WIDTH_PX;
  left = Math.max(margin, Math.min(left, window.innerWidth - THAI_CALENDAR_WIDTH_PX - margin));
  return { top, left };
}

/** Shows DD{sep}MM{sep}YYYY in พ.ศ. `value` and `onChange` stay civil ISO `YYYY-MM-DD` or empty. */
export function ThaiDateInput({
  id,
  value,
  onChange,
  disabled,
  compact = false,
  className = "",
  inputClassName = "",
  displaySeparator = "/",
}: {
  id?: string;
  value: string;
  onChange: (iso: string) => void;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  inputClassName?: string;
  displaySeparator?: "/" | "-";
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const format = useCallback((iso: string) => formatDisplayDate(iso, displaySeparator), [displaySeparator]);
  const [text, setText] = useState(() => formatDisplayDate(value, displaySeparator));
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [popoverAt, setPopoverAt] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    queueMicrotask(() => { setPortalReady(true); });
  }, []);

  useEffect(() => {
    if (!focused) queueMicrotask(() => setText(format(value)));
  }, [focused, format, value]);

  const alignPopover = useCallback(() => {
    const anchor = inputRef.current;
    if (!anchor) return;
    setPopoverAt(thaiCalendarPosition(anchor.getBoundingClientRect()));
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    alignPopover();
  }, [alignPopover, open]);

  useEffect(() => {
    if (!open) return;
    const onRelayout = () => alignPopover();
    window.addEventListener("resize", onRelayout);
    window.addEventListener("scroll", onRelayout, true);
    return () => {
      window.removeEventListener("resize", onRelayout);
      window.removeEventListener("scroll", onRelayout, true);
    };
  }, [alignPopover, open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <input
        ref={inputRef}
        id={id}
        inputMode="numeric"
        placeholder={displaySeparator === "/" ? "วว/ดด/ปปปป" : "วว-ดด-ปปปป"}
        autoComplete="off"
        disabled={disabled}
        value={text}
        aria-haspopup="dialog"
        className={`${thaiDateFieldClass(compact)} ${inputClassName}`}
        onFocus={() => {
          setFocused(true);
          if (!disabled) {
            setOpen(true);
            requestAnimationFrame(() => alignPopover());
          }
        }}
        onClick={() => {
          if (!disabled) {
            setOpen(true);
            requestAnimationFrame(() => alignPopover());
          }
        }}
        onBlur={() => {
          setFocused(false);
          const iso = normalizeFlexibleDate(text);
          onChange(iso);
          setText(iso ? format(iso) : "");
        }}
        onChange={(event) => setText(event.target.value)}
      />
      {!disabled && portalReady && popoverAt != null
        ? createPortal(
            <FixedPopoverMotion
              show={open}
              motionKey="thai-date-popover"
              className="fixed z-[140]"
              style={{ top: popoverAt.top, left: popoverAt.left }}
            >
              <div ref={popoverRef}>
                <ThaiCalendarPopover
                  value={value}
                  onSelect={(iso) => {
                    onChange(iso);
                    setText(format(iso));
                    setOpen(false);
                  }}
                />
              </div>
            </FixedPopoverMotion>,
            document.body,
          )
        : null}
    </div>
  );
}

export function lineItemDisplayParts(
  name: string,
  spec?: string,
): { primary: string; secondary: string } {
  const trimmedSpec = (spec ?? "").trim();
  if (trimmedSpec) {
    return { primary: name.trim() || "—", secondary: trimmedSpec };
  }
  const parts = name
    .split(/\r?\n/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return { primary: parts[0]!, secondary: parts.slice(1).join(" · ") };
  }
  return { primary: name.trim() || "—", secondary: "" };
}

export type LineItemPricingMeta = {
  unit?: string;
  unitPrice?: string;
  discount?: string;
  total?: string;
};

const PRICING_FIELD_ORDER = [
  ["unit", "หน่วย"],
  ["unitPrice", "ราคา/หน่วย"],
  ["discount", "ส่วนลด"],
  ["total", "รวม"],
] as const;

function pricingValue(value: string | undefined): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed || trimmed === "—") return "";
  return trimmed;
}

function formatPricingChipValue(key: keyof LineItemPricingMeta, value: string): string {
  if (key === "unit") return value;
  const stripped = value.replace(/,/g, "").trim();
  if (!stripped || !/^-?\d+(\.\d+)?$/.test(stripped)) return value;
  return formatBaht(stripped);
}

/** หน่วยจาก parse ที่ว่างจะถูกเติม «หน่วย» — ไม่แสดงในชิป */
function lineItemUnitForDisplay(unit: string | undefined): string {
  const trimmed = pricingValue(unit);
  if (!trimmed || trimmed === "หน่วย") return "";
  return trimmed;
}

/** แยกข้อความแบบ «หน่วย: Set · ราคา/หน่วย: …» เป็นฟิลด์ราคา */
export function lineItemPricingFromText(text: string): LineItemPricingMeta | null {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (!trimmed) return null;
  const segments = trimmed.split(/\s*·\s*/).map((part) => part.trim()).filter(Boolean);
  if (segments.length < 2) return null;

  const meta: LineItemPricingMeta = {};
  let matched = 0;

  for (const segment of segments) {
    const colon = segment.match(/^(.+?):\s*(.+)$/);
    if (colon) {
      const label = colon[1]!.trim();
      const value = colon[2]!.trim();
      if (label === "หน่วย") {
        meta.unit = value;
        matched++;
      } else if (label === "ราคา/หน่วย") {
        meta.unitPrice = value;
        matched++;
      } else if (label === "ส่วนลด") {
        meta.discount = value;
        matched++;
      } else if (label === "รวม") {
        meta.total = value;
        matched++;
      }
      continue;
    }

    const spaceUnit = segment.match(/^หน่วย\s+(.+)$/);
    if (spaceUnit) {
      meta.unit = spaceUnit[1]!.trim();
      matched++;
      continue;
    }
    if (segment.startsWith("ราคา/หน่วย ")) {
      meta.unitPrice = segment.slice("ราคา/หน่วย ".length).trim();
      matched++;
      continue;
    }
    if (segment.startsWith("ส่วนลด ")) {
      meta.discount = segment.slice("ส่วนลด ".length).trim();
      matched++;
      continue;
    }
    if (segment.startsWith("รวม ")) {
      meta.total = segment.slice("รวม ".length).trim();
      matched++;
    }
  }

  return matched >= 2 ? meta : null;
}

export function lineItemPricingChipItems(
  meta: LineItemPricingMeta,
  options?: { omit?: (keyof LineItemPricingMeta)[]; showEmpty?: (keyof LineItemPricingMeta)[] },
): { label: string; value: string }[] {
  const omit = new Set(options?.omit ?? []);
  const showEmpty = new Set(options?.showEmpty ?? []);
  const items: { label: string; value: string }[] = [];
  for (const [key, label] of PRICING_FIELD_ORDER) {
    if (omit.has(key)) continue;
    const raw = key === "unit" ? lineItemUnitForDisplay(meta.unit) : pricingValue(meta[key]);
    const value = raw ? formatPricingChipValue(key, raw) : "";
    if (value) {
      items.push({ label, value });
      continue;
    }
    if (showEmpty.has(key)) {
      items.push({ label, value: key === "unit" ? "—" : "" });
    }
  }
  return items.length >= 2 ? items : [];
}

function mergeLineItemPricing(
  ...sources: (LineItemPricingMeta | null | undefined)[]
): LineItemPricingMeta {
  const merged: LineItemPricingMeta = {};
  for (const source of sources) {
    if (!source) continue;
    if (pricingValue(source.unit)) merged.unit = source.unit!.trim();
    if (pricingValue(source.unitPrice)) merged.unitPrice = source.unitPrice!.trim();
    if (pricingValue(source.discount)) merged.discount = source.discount!.trim();
    if (pricingValue(source.total)) merged.total = source.total!.trim();
  }
  return merged;
}

function proseAfterPricingStrip(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  const parsed = lineItemPricingFromText(trimmed);
  if (!parsed) return trimmed;
  const chipItems = lineItemPricingChipItems(parsed);
  if (chipItems.length < 2) return trimmed;
  const segments = trimmed.split(/\s*·\s*/).map((part) => part.trim()).filter(Boolean);
  const allPricing = segments.every((segment) => {
    const colon = segment.match(/^(.+?):\s*(.+)$/);
    if (colon) {
      const label = colon[1]!.trim();
      return label === "หน่วย" || label === "ราคา/หน่วย" || label === "ส่วนลด" || label === "รวม";
    }
    return (
      /^หน่วย\s+/.test(segment) ||
      segment.startsWith("ราคา/หน่วย ") ||
      segment.startsWith("ส่วนลด ") ||
      segment.startsWith("รวม ")
    );
  });
  return allPricing ? "" : trimmed;
}

function LineItemPricingStrip({
  meta,
  omit,
  showEmpty,
  variant = "chip",
  className,
}: {
  meta: LineItemPricingMeta;
  omit?: (keyof LineItemPricingMeta)[];
  showEmpty?: (keyof LineItemPricingMeta)[];
  variant?: "chip" | "plain";
  className?: string;
}) {
  const items = lineItemPricingChipItems(meta, { omit, showEmpty });
  if (items.length === 0) return null;
  const itemClass =
    variant === "plain"
      ? "inline-flex max-w-full min-w-0 items-baseline gap-1"
      : "inline-flex max-w-full min-w-0 items-baseline gap-1 rounded-md border border-line/55 bg-white/55 px-1.5 py-0.5 shadow-[0_1px_2px_rgba(58,82,120,0.05)]";
  return (
    <div
      className={`flex flex-wrap items-baseline gap-x-2 gap-y-0.5 ${className ?? ""}`}
      role="group"
      aria-label="รายละเอียดราคา"
    >
      {items.map(({ label, value }) => (
        <span key={label} className={itemClass}>
          <span className="shrink-0 text-[0.6875rem] leading-snug text-muted">{label}</span>
          <span className="num min-w-[0.35rem] truncate text-[0.6875rem] leading-snug text-ink tabular-nums">
            {value || "\u00a0"}
          </span>
        </span>
      ))}
    </div>
  );
}

/** ชื่อรายการบรรทัดแรก รายละเอียด/สเปกบรรทัดสอง (ถ้ามี). */
export function LineItemDetail({
  name,
  spec,
  className,
  pricingMeta,
  hidePricingChips = false,
  pricingChipsAfterSpec = false,
  omitPricingKeys,
  showEmptyPricingKeys,
  pricingStripVariant,
}: {
  name: string;
  spec?: string;
  className?: string;
  pricingMeta?: LineItemPricingMeta;
  /** ตัดข้อความราคาซ้ำ — ใช้เมื่อตารางมีคอลัมน์ราคาแล้ว */
  hidePricingChips?: boolean;
  /** วางชิปราคาหลังสเปก (บรรทัดล่างสุด) */
  pricingChipsAfterSpec?: boolean;
  omitPricingKeys?: (keyof LineItemPricingMeta)[];
  /** แสดงชิปแม้ค่าว่าง (เช่น หน่วยที่ไม่ระบุในเอกสาร) */
  showEmptyPricingKeys?: (keyof LineItemPricingMeta)[];
  pricingStripVariant?: "chip" | "plain";
}) {
  const { primary, secondary } = lineItemDisplayParts(name, spec);
  const mergedPricing = mergeLineItemPricing(
    lineItemPricingFromText(secondary),
    lineItemPricingFromText(spec ?? ""),
    pricingMeta,
  );
  const chipOptions = { omit: omitPricingKeys, showEmpty: showEmptyPricingKeys };
  const chipItems = lineItemPricingChipItems(mergedPricing, chipOptions);
  const showChips =
    !hidePricingChips &&
    (chipItems.length >= 2 ||
      (pricingChipsAfterSpec && chipItems.length === 1 && chipItems[0]?.label === "หน่วย"));

  const prose = proseAfterPricingStrip(secondary);
  const chips = showChips ? (
    <LineItemPricingStrip
      meta={mergedPricing}
      omit={omitPricingKeys}
      showEmpty={showEmptyPricingKeys}
      variant={pricingStripVariant}
      className={pricingChipsAfterSpec ? "mt-0.5 w-full" : undefined}
    />
  ) : null;

  const hasBelow = Boolean(showChips || prose);
  return (
    <div
      className={`flex flex-col justify-center gap-1 py-0.5${hasBelow ? " min-h-[2.5rem]" : ""} ${className ?? ""}`}
    >
      <span className="text-sm leading-snug text-ink [overflow-wrap:anywhere]">{primary}</span>
      {pricingChipsAfterSpec ? (
        <>
          {prose ? (
            <span className="text-xs leading-snug text-muted [overflow-wrap:anywhere]">{prose}</span>
          ) : null}
          {chips}
        </>
      ) : (
        <>
          {chips}
          {prose ? (
            <span className="text-xs leading-snug text-muted [overflow-wrap:anywhere]">{prose}</span>
          ) : null}
        </>
      )}
    </div>
  );
}

/** Inline group name — one native input only (a second painted label doubles glyphs when selecting). */
export const EditableGroupNameInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { wrapperClassName?: string }
>(function EditableGroupNameInput(
  { className = "", wrapperClassName = "", value, placeholder, onFocus, onBlur, onPointerDown, title, ...props },
  ref,
) {
  void title;
  const defaultInputId = useId();
  const [live, setLive] = useState(false);
  const text = typeof value === "string" ? value : String(value ?? "");
  const empty = text.length === 0;
  const measure = text.length > 0 ? text : placeholder || "\u00a0";
  const shown = empty ? placeholder || "\u00a0" : text;
  const fieldClass = `lnw-editable-group-name ${className}`.trim();
  const wrapClass = `lnw-editable-group-name-wrap shrink-0${live ? " lnw-editable-group-name-wrap--live" : ""} ${wrapperClassName}`.trim();

  return (
    <span className={wrapClass}>
      <span className={`lnw-editable-group-name-sizer ${fieldClass}`} aria-hidden>
        {measure}
      </span>
      {live ? null : (
        <span
          className={`lnw-editable-group-name-face ${fieldClass}${empty ? " lnw-editable-group-name-face--empty" : ""}`}
          aria-hidden
        >
          {shown}
        </span>
      )}
      <input
        ref={ref}
        type="text"
        id={defaultInputId}
        name="lnw-editable-group-name"
        value={value}
        placeholder={live ? placeholder : ""}
        className={`${fieldClass}${live ? " lnw-editable-group-name--live" : " lnw-editable-group-name--idle"}`}
        onPointerDown={(event) => {
          flushSync(() => setLive(true));
          onPointerDown?.(event);
        }}
        onFocus={(event) => {
          setLive(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setLive(false);
          onBlur?.(event);
        }}
        {...props}
      />
    </span>
  );
});

export function PageHeader({
  title,
  icon,
  titleAddon,
}: {
  title: string;
  icon?: LucideIcon;
  titleAddon?: ReactNode;
}) {
  return (
    <header className="flex items-center gap-3">
      {icon ? (
        <span className="inline-flex size-6 shrink-0 items-center justify-center text-ink" aria-hidden>
          <LucideGlyph icon={icon} size={24} />
        </span>
      ) : null}
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <h1 className="flex min-h-6 items-center text-xl leading-6 text-balance md:text-2xl md:leading-6">{title}</h1>
        {titleAddon}
      </div>
    </header>
  );
}

export function PrimaryCtaLink({
  href,
  children,
  icon = UiIcons.home,
}: {
  href: string;
  children: ReactNode;
  icon?: LucideIcon;
}) {
  const label = typeof children === "string" ? children : String(children);
  const className = `glass-btn glass-btn-emphasis spring flex min-h-11 w-full items-center justify-center gap-2 rounded-[1.25rem] px-4 text-sm touch-manipulation ${focusRing}`;
  const body = (
    <>
      <LucideGlyph icon={icon} size={20} className="shrink-0 text-ink" />
      <span className="glass-btn-label text-ink">{label}</span>
    </>
  );
  if (href.startsWith("/api/")) {
    return (
      <a href={href} className={className}>
        {body}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {body}
    </Link>
  );
}

export function GlassTextLink({
  href,
  children,
  leadingRouteIcon = false,
}: {
  href: string;
  children: ReactNode;
  leadingRouteIcon?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`glass-btn glass-btn-quiet spring flex min-h-11 w-full shrink-0 items-center justify-between gap-3 rounded-[1.25rem] px-4 text-sm text-ink touch-manipulation md:w-auto ${focusRing}`}
    >
      <span className="glass-btn-label inline-flex min-w-0 items-center gap-2">
        {leadingRouteIcon ? <NavRouteIcon href={href} /> : null}
        <span className="whitespace-nowrap">{children}</span>
      </span>
      <ChevronEnd />
    </Link>
  );
}