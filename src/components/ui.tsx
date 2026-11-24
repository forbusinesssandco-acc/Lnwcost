"use client";

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { forwardRef, useEffect, useState } from "react";
import { formatDisplayDate, normalizeFlexibleDate } from "@/lib/dates";
import { flushSync } from "react-dom";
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

/** Shows DD-MM-YYYY. `value` and `onChange` stay ISO `YYYY-MM-DD` or empty. */
export function ThaiDateInput({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (iso: string) => void;
  disabled?: boolean;
}) {
  const [text, setText] = useState(() => formatDisplayDate(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(formatDisplayDate(value));
  }, [focused, value]);
  return (
    <TextInput
      inputMode="numeric"
      placeholder="วว-ดด-ปปปป"
      autoComplete="off"
      disabled={disabled}
      value={text}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const iso = normalizeFlexibleDate(text);
        onChange(iso);
        setText(iso ? formatDisplayDate(iso) : "");
      }}
      onChange={(event) => setText(event.target.value)}
    />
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