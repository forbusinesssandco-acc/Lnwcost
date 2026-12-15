"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { GlassTextLink, focusRing } from "@/components/ui";
import { openCookiePreferences } from "@/lib/cookie-consent/preferences";

function SiteLegalFooterPanel({ placement }: { placement: "fixed" | "inline" }) {
  const placementClass =
    placement === "fixed"
      ? "pointer-events-none fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-20 md:inset-x-auto md:bottom-4 md:left-[var(--shell-content-pl)] md:right-[var(--content-margin-end)] md:px-4"
      : "relative z-0 w-full min-w-0";

  const frameClass =
    placement === "fixed"
      ? "pointer-events-auto mx-auto flex w-full max-w-6xl flex-col gap-3 rounded-2xl glass px-3.5 py-3 sm:px-4 sm:py-3.5 md:flex-row md:items-center md:justify-between md:gap-4"
      : "pointer-events-auto flex w-full min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-4";

  return (
    <footer className={`site-legal-footer ${placementClass}`} aria-label="ข้อมูลบริการ">
      <div className={frameClass}>
        <p className="shrink-0 text-center text-xs text-muted md:text-start">ช่วงทดสอบ ไม่มีค่าใช้จ่าย</p>
        <nav
          className="flex w-full min-w-0 flex-col gap-2 md:w-auto md:flex-row md:flex-wrap md:justify-end md:gap-2"
          aria-label="กฎหมาย"
        >
          <GlassTextLink href="/privacy">นโยบายความเป็นส่วนตัว</GlassTextLink>
          <GlassTextLink href="/terms">ข้อกำหนดการใช้งาน</GlassTextLink>
          <button
            type="button"
            className={`glass-btn glass-btn-quiet spring flex min-h-11 w-full shrink-0 items-center justify-between gap-3 rounded-[1.25rem] px-4 text-sm text-ink touch-manipulation md:w-auto ${focusRing}`}
            onClick={() => openCookiePreferences()}
          >
            <span className="whitespace-nowrap">การตั้งค่าคุกกี้</span>
            <span className="text-muted" aria-hidden>
              ›
            </span>
          </button>
        </nav>
      </div>
    </footer>
  );
}

export function SiteLegalFooter({ placement = "fixed" }: { placement?: "fixed" | "inline" }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    queueMicrotask(() => { setMounted(true); });
  }, []);
  const panel = <SiteLegalFooterPanel placement={placement} />;
  if (placement === "inline") return panel;
  if (!mounted) return null;
  return createPortal(panel, document.body);
}