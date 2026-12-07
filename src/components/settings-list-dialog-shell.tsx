"use client";

import type { LucideIcon } from "@/components/icons";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { Button, SectionHead } from "@/components/ui";

const overlayClass = "mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]";
const LIST_BODY_SCROLL_CAP_PX = 416;

function listBodyScrollCapPx() {
  if (typeof window === "undefined") return LIST_BODY_SCROLL_CAP_PX;
  return Math.min(window.innerHeight * 0.52, LIST_BODY_SCROLL_CAP_PX);
}

export function SettingsListDialogShell({
  open,
  onDismiss,
  title,
  titleId,
  icon,
  hint,
  headerAside,
  children,
  footerAside,
}: {
  open: boolean;
  onDismiss: () => void;
  title: string;
  titleId: string;
  icon: LucideIcon;
  hint?: string;
  headerAside?: ReactNode;
  children: ReactNode;
  footerAside?: ReactNode;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [scrollBody, setScrollBody] = useState(false);

  useLayoutEffect(() => {
    if (!open) {
      queueMicrotask(() => { setScrollBody(false); });
      return;
    }
    const el = bodyRef.current;
    if (!el) return;

    const measure = () => {
      const cap = listBodyScrollCapPx();
      setScrollBody(el.scrollHeight > cap + 2);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, children]);

  return (
    <DismissibleOverlay open={open} onDismiss={onDismiss} contentClassName={overlayClass}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="settings-list-dialog glass-card flex w-full max-h-[min(88dvh,40rem)] flex-col overflow-hidden rounded-3xl"
      >
        <header className="flex shrink-0 items-start gap-2 border-b border-[var(--line)] px-4 pt-4 pb-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <SectionHead icon={icon} title={title} titleId={titleId} />
            {hint ? <p className="mt-2 text-pretty text-sm text-muted">{hint}</p> : null}
          </div>
          {headerAside ? <div className="shrink-0 pt-1">{headerAside}</div> : null}
        </header>
        <div
          ref={bodyRef}
          className={`settings-list-dialog-body min-w-0 px-4 py-3 sm:px-5 sm:py-4 ${
            scrollBody
              ? "settings-list-dialog-body--scroll max-h-[min(52dvh,26rem)] overflow-x-auto overflow-y-auto overscroll-contain"
              : "overflow-x-auto overflow-y-visible"
          }`}
        >
          {children}
        </div>
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">{footerAside}</div>
          <Button type="button" variant="cancel" className="min-h-11 min-w-[5.5rem] rounded-2xl" onClick={onDismiss}>
            ปิด
          </Button>
        </footer>
      </div>
    </DismissibleOverlay>
  );
}