"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { focusRing } from "@/components/ui";

type DismissibleOverlayProps = {
  onDismiss: () => void;
  children: ReactNode;
  /** Extra classes on the content shell (not the scrim). */
  contentClassName?: string;
  align?: "center" | "bottom";
  zIndexClass?: string;
};

export function DismissibleOverlay({
  onDismiss,
  children,
  contentClassName = "",
  align = "center",
  zIndexClass = "z-[100]",
}: DismissibleOverlayProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onDismiss]);

  if (!mounted) return null;

  const alignClass =
    align === "bottom"
      ? "items-end justify-center pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center sm:pb-0"
      : "items-center justify-center";

  return createPortal(
    <div className={`fixed inset-0 ${zIndexClass} flex p-2 sm:p-4 ${alignClass}`}>
      <button
        type="button"
        aria-label="หุบ"
        className={`absolute inset-0 cursor-default bg-ink/45 backdrop-blur-sm ${focusRing}`}
        onClick={onDismiss}
      />
      <div className={`relative z-10 outline-none ${contentClassName || "w-full"}`}>{children}</div>
    </div>,
    document.body,
  );
}