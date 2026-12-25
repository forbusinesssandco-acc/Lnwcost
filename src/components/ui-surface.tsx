"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { forwardRef } from "react";
import { LucideGlyph, UiIcons, type LucideIcon } from "@/components/icons";

export const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)]";

/** ที่อยู่หลายบรรทัด — ไม่มีมุม resize (เหมือน TextInput) */
export const addressTextareaClass = `glass-chip w-full min-h-12 resize-none rounded-xl px-3 py-2 text-base text-ink ${focusRing}`;

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`glass-card rounded-3xl p-4 ${className}`}>{children}</section>;
}

/** Operate list pages — one surface, rows divided; no nested glass cards */
export const operateRecordListClass =
  "operate-record-list flex min-w-0 flex-col divide-y divide-[var(--line)]";
export const operateRecordRowClass =
  "operate-record-row flex flex-wrap items-center gap-2 py-3.5 sm:items-center sm:gap-3";

export const BentoTile = forwardRef<
  HTMLElement,
  {
    children: ReactNode;
    className?: string;
    span?: "bento-span-6" | "bento-span-4" | "bento-span-3" | "bento-span-2";
    plain?: boolean;
    id?: string;
  }
>(function BentoTile({ children, className = "", span = "bento-span-6", plain = false, id }, ref) {
  const surface = plain ? "bento-tile" : "glass-card bento-tile rounded-3xl p-4";
  return (
    <section ref={ref} id={id} className={`${surface} ${span} ${className}`}>
      {children}
    </section>
  );
});

export function SectionHead({
  icon,
  title,
  hint,
  titleId,
}: {
  icon?: LucideIcon;
  title: string;
  hint?: string;
  titleId?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      {icon ? (
        <span className="inline-flex size-[22px] shrink-0 items-center justify-center text-ink" aria-hidden>
          <LucideGlyph icon={icon} size={22} />
        </span>
      ) : null}
      <div className="min-w-0">
        <h2 id={titleId} className="truncate font-normal leading-none">
          {title}
        </h2>
        {hint ? <p className="mt-1 text-xs leading-normal text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}

export const iconActionClass =
  "glass-btn glass-btn-quiet spring flex h-16 flex-row items-center justify-center gap-2 rounded-[1.25rem] px-3 py-2 text-center touch-manipulation";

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

export function EmptyState({
  title,
  description,
  icon = UiIcons.emptyList,
  iconClassName = "text-emerald",
  action,
  unframed = false,
  align = "center",
  showIcon = true,
}: {
  title: string;
  description?: string;
  icon?: LucideIcon;
  iconClassName?: string;
  action?: ReactNode;
  /** ไม่ใช้การ์ด glass — ข้อความเปล่าเฉย ๆ */
  unframed?: boolean;
  /** ชิดซ้าย (เช่น รายการว่างใต้หัวข้อ Operate) */
  align?: "center" | "start";
  showIcon?: boolean;
}) {
  const layout =
    align === "start"
      ? "flex flex-col items-start py-4 text-start"
      : "flex flex-col items-center px-4 py-10 text-center";
  const body = (
    <>
      {showIcon ? (
        <LucideGlyph icon={icon} size={36} className={`shrink-0 ${iconClassName}`} aria-hidden />
      ) : null}
      <h2 className={`text-base text-ink ${showIcon ? "mt-4" : ""}`}>{title}</h2>
      {description ? (
        <p
          className={`mt-2 text-pretty text-sm text-muted ${align === "start" ? "max-w-prose" : "max-w-sm"}`}
        >
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-6 w-full min-w-[11rem] max-w-[16rem]">{action}</div> : null}
    </>
  );
  if (unframed) return <div className={layout}>{body}</div>;
  return <Card className={layout}>{body}</Card>;
}