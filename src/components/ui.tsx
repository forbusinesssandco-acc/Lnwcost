"use client";

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ThaiCalendarPopover } from "@/components/thai-date-picker";
import { formatDisplayDate, normalizeFlexibleDate } from "@/lib/dates";
import { formatQtyAmount, formatQtyFieldInput, parseQtyNumber } from "@/utils/format";
import { createPortal, flushSync } from "react-dom";
import Link from "next/link";
import { ChevronEnd, LucideGlyph, UiIcons, type LucideIcon } from "@/components/icons";
import { GlassHint, glassHintTooltipClass as glassHintTooltipClassName } from "@/components/glass-hint";

export const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]";

/** Shared compact glass chip for EditableGroupNameInput (home import + quick compare). */
export function editableGroupNameFieldClass(editing: boolean) {
  return `glass-chip rounded-xl text-sm outline-none ${
    editing ? "lnw-editable-group-name--editing focus:border-emerald/35 focus:ring-2 focus:ring-emerald/12" : ""
  } ${focusRing}`;
}

const focus = focusRing;

const glassIconBtnClass = `glass-btn glass-btn-quiet spring flex size-11 items-center justify-center rounded-2xl touch-manipulation disabled:opacity-40 ${focusRing}`;

/** ป้ายคำอธิบายเมื่อโฮเวอร์ — พื้นขาวทึบ (ดู `.glass-hint-tooltip` ใน globals.css) */
export const glassHintTooltipClass = glassHintTooltipClassName;

/** ปุ่มไอคอน glass พร้อมป้ายคำอธิบายเมื่อโฮเวอร์ (เดสก์ท็อป) */
export function GlassHintIconButton({
  hint,
  ariaLabel,
  hintClassName = "",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  hint: string;
  ariaLabel: string;
  hintClassName?: string;
  children: ReactNode;
}) {
  return (
    <GlassHint hint={hint} hintClassName={hintClassName}>
      <button type="button" aria-label={ariaLabel} className={`${glassIconBtnClass} ${className}`} {...props}>
        {children}
      </button>
    </GlassHint>
  );
}

export function Button({
  variant = "primary",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "danger" | "confirm" | "cancel" }) {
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

export function Field({
  label,
  children,
  htmlFor,
}: {
  label: string;
  children: ReactNode;
  /** Pair label with control `id` (WCAG); avoids wrong focus/autofill when several fields look alike */
  htmlFor?: string;
}) {
  if (htmlFor) {
    return (
      <div className="block">
        <label htmlFor={htmlFor} className="mb-1.5 block text-sm text-ink">
          {label}
        </label>
        {children}
      </div>
    );
  }
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-ink">{label}</span>
      {children}
    </label>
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
      className={`glass-switch spring ${focusRing} ${className}`}
      onClick={() => onChange(!checked)}
    >
      <span className="glass-switch__thumb" aria-hidden />
    </button>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`glass-chip min-h-12 w-full rounded-2xl px-3 text-base text-ink outline-none focus:border-emerald/40 focus:ring-2 focus:ring-emerald/15 ${focusRing} ${props.className ?? ""}`}
    />
  );
}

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
  return (
    <div
      className={`flex max-w-full items-center ${qtyStepperShell} ${
        isPo ? "h-[1.375rem] w-fit min-w-[5.25rem] justify-between gap-px p-px" : "gap-0.5 gap-px p-0.5"
      }`}
      title="จำนวน"
    >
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
      <input
        type="text"
        inputMode="decimal"
        aria-label="จำนวน"
        title={value}
        value={value}
        disabled={disabled}
        className={`num min-w-0 flex-1 px-1 text-center text-ink outline-none ${focusRing} ${
          isPo
            ? "h-[1.25rem] min-w-[2.75rem] border-0 bg-transparent text-sm leading-snug focus:ring-0"
            : "h-6 min-w-[3.5rem] rounded-md bg-white text-[0.6875rem] leading-snug focus:ring-2 focus:ring-emerald/15"
        }`}
        size={Math.max(4, value.replace(/,/g, "").length)}
        onChange={(event) => onChange(formatQtyFieldInput(event.target.value))}
        onBlur={() => {
          onChange(formatQtyAmount(value));
          onBlur?.();
        }}
      />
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
    </div>
  );
}

const thaiDateFieldClass = (compact: boolean) =>
  `glass-chip num max-w-full text-ink outline-none focus:border-emerald/40 focus:ring-2 focus:ring-emerald/15 ${focusRing} ${
    compact
      ? "thai-date-field--compact w-[6.85rem] rounded-md px-1.5 text-sm"
      : "min-h-12 w-full rounded-2xl px-3 text-base"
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

/** Shows DD-MM-YYYY in พ.ศ. `value` and `onChange` stay civil ISO `YYYY-MM-DD` or empty. */
export function ThaiDateInput({
  value,
  onChange,
  disabled,
  compact = false,
  className = "",
  inputClassName = "",
}: {
  value: string;
  onChange: (iso: string) => void;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  inputClassName?: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(() => formatDisplayDate(value));
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [popoverAt, setPopoverAt] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!focused) setText(formatDisplayDate(value));
  }, [focused, value]);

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
        inputMode="numeric"
        placeholder="วว-ดด-ปปปป"
        autoComplete="off"
        disabled={disabled}
        value={text}
        aria-expanded={open}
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
          setText(iso ? formatDisplayDate(iso) : "");
        }}
        onChange={(event) => setText(event.target.value)}
      />
      {open && !disabled && portalReady && popoverAt != null
        ? createPortal(
            <div
              ref={popoverRef}
              className="fixed z-[140]"
              style={{ top: popoverAt.top, left: popoverAt.left }}
            >
              <ThaiCalendarPopover
                value={value}
                onSelect={(iso) => {
                  onChange(iso);
                  setText(formatDisplayDate(iso));
                  setOpen(false);
                }}
              />
            </div>,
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

/** หน่วยจาก parse ที่ว่างจะถูกเติม «หน่วย» — ไม่แสดงในชิป */
export function lineItemUnitForDisplay(unit: string | undefined): string {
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
    const value = key === "unit" ? lineItemUnitForDisplay(meta.unit) : pricingValue(meta[key]);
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

export function LineItemPricingStrip({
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
  const showChips = !hidePricingChips && chipItems.length >= 2;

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
  { className = "", wrapperClassName = "", value, placeholder, onFocus, onBlur, onPointerDown, ...props },
  ref,
) {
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

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`glass-card rounded-3xl p-4 ${className}`}>{children}</section>;
}

/** Single glass surface for bento cells — avoid nesting Card inside Card */
export const BentoTile = forwardRef<
  HTMLElement,
  {
    children: ReactNode;
    className?: string;
    span?: "bento-span-6" | "bento-span-4" | "bento-span-3" | "bento-span-2";
    /** No glass fill, border, or shadow — e.g. icon rail on home */
    plain?: boolean;
  }
>(function BentoTile({ children, className = "", span = "bento-span-6", plain = false }, ref) {
  const surface = plain ? "bento-tile" : "glass-card bento-tile rounded-3xl p-4";
  return (
    <section ref={ref} className={`${surface} ${span} ${className}`}>
      {children}
    </section>
  );
});

export function PageHeader({
  title,
  hint,
  icon,
}: {
  title: string;
  hint?: string;
  icon?: LucideIcon;
}) {
  const caption = hint;
  return (
    <header className={`flex gap-3 ${caption ? "items-start" : "items-center"}`}>
      {icon ? (
        <span className="inline-flex shrink-0 text-ink" aria-hidden>
          <LucideGlyph icon={icon} size={28} />
        </span>
      ) : null}
      <div className="min-w-0">
        <h1 className="text-[1.75rem] leading-tight text-balance md:text-[2rem]">{title}</h1>
        {caption ? <p className="mt-0.5 max-w-md text-sm text-muted">{caption}</p> : null}
      </div>
    </header>
  );
}

export function SectionHead({
  icon,
  title,
  hint,
  titleId,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  titleId?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="inline-flex shrink-0 text-ink" aria-hidden>
        <LucideGlyph icon={icon} size={22} />
      </span>
      <div className="min-w-0">
        <h2 id={titleId} className="truncate font-normal">
          {title}
        </h2>
        {hint ? <p className="text-xs text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}

const iconActionClass =
  "glass-btn glass-btn-quiet spring flex h-16 flex-row items-center justify-center gap-2 rounded-[1.25rem] px-3 py-2 text-center touch-manipulation";

export function IconActionLink({
  href,
  label,
  icon,
  emphasis,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  emphasis?: boolean;
}) {
  const labelClass = emphasis ? "text-ink" : "text-muted";
  const className = `${iconActionClass} ${emphasis ? "glass-btn-emphasis" : ""} ${focusRing}`;
  const content = (
    <>
      <LucideGlyph icon={icon} size={26} className="shrink-0 text-ink" />
      <span className={`text-xs leading-tight ${labelClass}`}>{label}</span>
    </>
  );
  if (href.startsWith("/api/")) {
    return (
      <a href={href} className={className}>
        {content}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {content}
    </Link>
  );
}

export function IconActionButton({
  label,
  icon,
  emphasis,
  iconClassName = "text-ink",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  icon: LucideIcon;
  emphasis?: boolean;
  iconClassName?: string;
}) {
  const labelClass = emphasis ? "text-ink" : "text-muted";
  return (
    <button
      type="button"
      className={`${iconActionClass} ${emphasis ? "glass-btn-emphasis" : ""} disabled:opacity-45 ${focusRing} ${className}`}
      {...props}
    >
      <LucideGlyph icon={icon} size={26} className={`shrink-0 ${iconClassName}`} />
      <span className={`text-xs leading-tight ${labelClass}`}>{label}</span>
    </button>
  );
}

export function StatusChip({
  tone,
  children,
  onClick,
  className = "",
  ...props
}: {
  tone: "ok" | "warn" | "neutral";
  children: ReactNode;
  onClick?: () => void;
  className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "onClick" | "children" | "className">) {
  const toneClass = {
    ok: "status-chip-ok",
    warn: "status-chip-warn",
    neutral: "status-chip-neutral",
  }[tone];
  const shellClass = `inline-flex min-h-8 items-center gap-2 rounded-full border px-3 py-1 text-sm ${toneClass} ${className}`.trim();
  const dot = (
    <span
      className={`status-dot size-2 shrink-0 rounded-full ${tone === "ok" ? "bg-emerald" : tone === "warn" ? "bg-amber" : "bg-muted"}`}
      aria-hidden
    />
  );
  if (onClick) {
    return (
      <button
        type="button"
        className={`${shellClass} touch-manipulation ${focusRing}`}
        onClick={onClick}
        {...props}
      >
        {dot}
        {children}
      </button>
    );
  }
  return (
    <span className={shellClass}>
      {dot}
      {children}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  icon = UiIcons.emptyList,
  action,
}: {
  title: string;
  description: string;
  icon?: LucideIcon;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center py-8 text-center">
      <LucideGlyph icon={icon} size={32} className="text-ink" />
      <h2 className="mt-3 text-base">{title}</h2>
      <p className="mt-1 max-w-xs text-xs text-muted">{description}</p>
      {action ? <div className="mt-4 w-full max-w-[9.5rem]">{action}</div> : null}
    </Card>
  );
}

export function ActionTile({
  href,
  title,
  detail,
}: {
  href: string;
  title: string;
  detail: string;
  accent?: "primary" | "neutral";
}) {
  return (
    <Link
      href={href}
      className={`glass-btn glass-btn-quiet spring flex min-h-[5.25rem] flex-col justify-center rounded-[1.25rem] p-4 touch-manipulation ${focusRing}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 text-left">
          <span className="block text-ink">{title}</span>
          <span className="mt-0.5 block text-sm text-muted">{detail}</span>
        </div>
        <ChevronEnd />
      </div>
    </Link>
  );
}

export function PrimaryCtaLink({
  href,
  children,
  icon = UiIcons.recordBill,
}: {
  href: string;
  children: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <IconActionLink href={href} label={typeof children === "string" ? children : String(children)} icon={icon} emphasis />
  );
}

export function GlassTextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`glass-btn glass-btn-quiet spring flex min-h-11 w-full items-center justify-between gap-3 rounded-[1.25rem] px-4 text-sm text-ink touch-manipulation ${focusRing}`}
    >
      <span>{children}</span>
      <ChevronEnd />
    </Link>
  );
}