"use client";

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ThaiCalendarPopover } from "@/components/thai-date-picker";
import { formatDisplayDate, normalizeFlexibleDate } from "@/lib/dates";
import { createPortal, flushSync } from "react-dom";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ChevronEnd, LucideGlyph, UiIcons } from "@/components/icons";

export const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald";

/** Shared compact glass chip for EditableGroupNameInput (home import + quick compare). */
export function editableGroupNameFieldClass(editing: boolean) {
  return `glass-chip rounded-xl text-sm outline-none ${
    editing ? "lnw-editable-group-name--editing focus:border-emerald/35 focus:ring-2 focus:ring-emerald/12" : ""
  } ${focusRing}`;
}

const focus = focusRing;

const glassIconBtnClass = `glass-btn glass-btn-quiet spring flex size-11 items-center justify-center rounded-2xl touch-manipulation disabled:opacity-40 ${focusRing}`;

/** ป้ายคำอธิบายเมื่อโฮเวอร์ — พื้นขาวทึบ (ดู `.glass-hint-tooltip` ใน globals.css) */
export const glassHintTooltipClass = "glass-hint-tooltip";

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
    <span className="group/glass-hint relative inline-flex shrink-0">
      <button type="button" aria-label={ariaLabel} className={`${glassIconBtnClass} ${className}`} {...props}>
        {children}
      </button>
      <span role="tooltip" className={`${glassHintTooltipClass} ${hintClassName ?? ""}`}>
        {hint}
      </span>
    </span>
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
}: {
  label: string;
  children: ReactNode;
}) {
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

/** ชื่อรายการบรรทัดแรก รายละเอียด/สเปกบรรทัดสอง (ถ้ามี). */
export function LineItemDetail({
  name,
  spec,
  className,
}: {
  name: string;
  spec?: string;
  className?: string;
}) {
  const { primary, secondary } = lineItemDisplayParts(name, spec);
  return (
    <div
      className={`flex flex-col justify-center gap-0.5 py-0.5${secondary ? " min-h-[2.5rem]" : ""} ${className ?? ""}`}
    >
      <span className="text-sm leading-snug text-ink [overflow-wrap:anywhere]">{primary}</span>
      {secondary ? (
        <span className="text-xs leading-snug text-muted [overflow-wrap:anywhere]">{secondary}</span>
      ) : null}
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
export function BentoTile({
  children,
  className = "",
  span = "bento-span-6",
  plain = false,
}: {
  children: ReactNode;
  className?: string;
  span?: "bento-span-6" | "bento-span-4" | "bento-span-3" | "bento-span-2";
  /** No glass fill, border, or shadow — e.g. icon rail on home */
  plain?: boolean;
}) {
  const surface = plain ? "bento-tile" : "glass-card bento-tile rounded-3xl p-4";
  return <section className={`${surface} ${span} ${className}`}>{children}</section>;
}

export function PageHeader({
  title,
  hint,
  lead,
  icon,
}: {
  title: string;
  /** One short line under the title (preferred over `lead`) */
  hint?: string;
  /** @deprecated use `hint` — kept for gradual migration */
  lead?: string;
  icon?: LucideIcon;
}) {
  const caption = hint ?? lead;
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

export function SectionHead({ icon, title, hint }: { icon: LucideIcon; title: string; hint?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="inline-flex shrink-0 text-ink" aria-hidden>
        <LucideGlyph icon={icon} size={22} />
      </span>
      <div className="min-w-0">
        <h2 className="truncate font-normal">{title}</h2>
        {hint ? <p className="text-xs text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}

const iconActionClass =
  "glass-btn glass-btn-quiet spring flex min-h-[4.75rem] flex-col items-center justify-center gap-1.5 rounded-[1.25rem] px-3 py-3 text-center touch-manipulation";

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
      <LucideGlyph icon={icon} size={28} className="text-ink" />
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
      <LucideGlyph icon={icon} size={28} className={iconClassName} />
      <span className={`text-xs leading-tight ${labelClass}`}>{label}</span>
    </button>
  );
}

export function StatusChip({
  tone,
  children,
}: {
  tone: "ok" | "warn" | "neutral";
  children: ReactNode;
}) {
  const toneClass = {
    ok: "status-chip-ok",
    warn: "status-chip-warn",
    neutral: "status-chip-neutral",
  }[tone];
  return (
    <span className={`inline-flex min-h-8 items-center gap-2 rounded-full border px-3 py-1 text-sm ${toneClass}`}>
      <span
        className={`status-dot size-2 shrink-0 rounded-full ${tone === "ok" ? "bg-emerald" : tone === "warn" ? "bg-amber" : "bg-muted"}`}
        aria-hidden
      />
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