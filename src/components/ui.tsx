import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import Link from "next/link";
import { ChevronEnd, LucideGlyph, UiIcons } from "@/components/icons";

export const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald";

const focus = focusRing;

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "quiet" | "danger" }) {
  const styles = {
    primary: "interactive-liquid interactive-liquid-raised",
    quiet: "interactive-liquid interactive-liquid-quiet",
    danger: "interactive-liquid interactive-liquid-raised",
  }[variant];
  return (
    <button
      className={`spring min-h-12 rounded-[1.25rem] px-4 touch-manipulation disabled:opacity-45 disabled:transform-none ${styles} ${focus} ${className}`}
      {...props}
    />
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

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`glass-chip min-h-12 w-full rounded-2xl px-3 text-base text-ink outline-none focus:border-emerald/40 focus:ring-2 focus:ring-emerald/15 ${focusRing} ${props.className ?? ""}`}
    />
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`glass-card rounded-3xl p-4 ${className}`}>{children}</section>;
}

export function PageHeader({
  eyebrow,
  title,
  lead,
}: {
  eyebrow?: string;
  title: string;
  lead?: string;
}) {
  return (
    <header className="space-y-2">
      {eyebrow ? <p className="text-sm text-muted">{eyebrow}</p> : null}
      <h1 className="max-w-xl text-[1.75rem] leading-tight text-balance md:text-[2.125rem]">{title}</h1>
      {lead ? <p className="max-w-lg text-base leading-relaxed text-muted">{lead}</p> : null}
    </header>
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
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center py-10 text-center">
      <div className="glass-chip flex size-14 items-center justify-center rounded-2xl text-ink">
        <LucideGlyph icon={UiIcons.emptyList} size={28} />
      </div>
      <h2 className="mt-4 text-lg">{title}</h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">{description}</p>
      {action ? <div className="mt-5 w-full max-w-xs">{action}</div> : null}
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
      className={`interactive-liquid interactive-liquid-quiet spring flex min-h-[5.25rem] flex-col justify-center rounded-[1.25rem] p-4 touch-manipulation ${focusRing}`}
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

export function PrimaryCtaLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`interactive-liquid interactive-liquid-raised spring flex min-h-[3.35rem] w-full items-center justify-between gap-3 rounded-[1.25rem] px-4 text-base touch-manipulation ${focusRing}`}
    >
      <span className="flex min-w-0 items-center gap-3">
        <span className="liquid-icon-ring flex size-10 shrink-0 items-center justify-center rounded-xl">
          <LucideGlyph icon={UiIcons.camera} size={22} />
        </span>
        <span>{children}</span>
      </span>
      <ChevronEnd />
    </Link>
  );
}

export function GlassTextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`interactive-liquid interactive-liquid-quiet spring flex min-h-11 w-full items-center justify-between gap-3 rounded-[1.25rem] px-4 text-sm text-ink touch-manipulation ${focusRing}`}
    >
      <span>{children}</span>
      <ChevronEnd />
    </Link>
  );
}