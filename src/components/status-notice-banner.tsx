"use client";

import type { ReactNode } from "react";
import { AlertTriangle, CircleCheck, CircleX, Info } from "lucide-react";
import { LucideGlyph } from "@/components/icons";
import { type NoticeKind } from "@/lib/notice-kind";

const bannerIcons: Record<NoticeKind, typeof Info> = {
  success: CircleCheck,
  info: Info,
  warn: AlertTriangle,
  error: CircleX,
};

const bannerTone: Record<NoticeKind, string> = {
  success: "status-notice-banner--success",
  info: "status-notice-banner--info",
  warn: "status-notice-banner--warn",
  error: "status-notice-banner--error",
};

const bannerIconTone: Record<NoticeKind, string> = {
  success: "text-[var(--ok)]",
  info: "text-[var(--emerald)]",
  warn: "text-[var(--amber)]",
  error: "text-[var(--color-destructive)]",
};

export function StatusNoticeBanner({
  kind = "info",
  children,
  className = "",
}: {
  kind?: NoticeKind;
  children: ReactNode;
  className?: string;
}) {
  const Icon = bannerIcons[kind];
  return (
    <div
      className={`status-notice-banner flex gap-3 rounded-3xl border px-4 py-3 text-sm text-ink ${bannerTone[kind]} ${className}`}
      role="status"
    >
      <span className={`inline-flex shrink-0 pt-0.5 ${bannerIconTone[kind]}`} aria-hidden>
        <LucideGlyph icon={Icon} size={20} />
      </span>
      <div className="min-w-0 text-pretty leading-relaxed">{children}</div>
    </div>
  );
}