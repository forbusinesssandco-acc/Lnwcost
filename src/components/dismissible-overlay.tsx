"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { lnwSpringOverlay } from "@/components/motion-provider";
import { focusRing } from "@/components/ui";

/** Panel width tokens — use on `contentClassName`; do not pair with `max-w-full` on the same node. */
export const lnwOverlayPanelNarrow = "mx-auto w-full max-w-[min(22rem,calc(100%-0.5rem))]";
export const lnwOverlayPanelDefault = "mx-auto w-full max-w-[min(24rem,calc(100%-0.5rem))]";
export const lnwOverlayPanelWide = "mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]";

type DismissibleOverlayProps = {
  open: boolean;
  onDismiss: () => void;
  children: ReactNode;
  /** Extra classes on the content shell (not the scrim). */
  contentClassName?: string;
  align?: "center" | "bottom";
  zIndexClass?: string;
};

export function DismissibleOverlay({
  open,
  onDismiss,
  children,
  contentClassName = "",
  align = "center",
  zIndexClass = "z-[100]",
}: DismissibleOverlayProps) {
  const [mounted, setMounted] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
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
  }, [onDismiss, open]);

  if (!mounted) return null;

  const alignClass =
    align === "bottom"
      ? "items-end justify-center pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center sm:pb-0"
      : "items-center justify-center";

  const panelEnter = reduce ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.97, y: 10 };
  const panelAnimate = { opacity: 1, scale: 1, y: 0 };
  const panelExit = reduce ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 8 };

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="lnw-overlay"
          data-lnw-overlay=""
          className={`fixed inset-0 ${zIndexClass} flex p-2 sm:p-4 ${alignClass}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.22, ease: "easeOut" }}
        >
          <motion.button
            type="button"
            aria-label="หุบ"
            className={`absolute inset-0 cursor-default bg-ink/45 backdrop-blur-sm ${focusRing}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
            onClick={onDismiss}
          />
          <motion.div
            data-lnw-overlay-panel=""
            className={`lnw-overlay-panel relative z-10 min-w-0 outline-none ${contentClassName || lnwOverlayPanelDefault}`}
            initial={panelEnter}
            animate={panelAnimate}
            exit={panelExit}
            transition={reduce ? { duration: 0 } : lnwSpringOverlay}
          >
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}