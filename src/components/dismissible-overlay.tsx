"use client";

import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { lnwFadeScrim, lnwSpringOverlay } from "@/components/motion-provider";
import { focusRing } from "@/components/ui";

/** Panel width tokens — use on `contentClassName`; do not pair with `max-w-full` on the same node. */
export const lnwOverlayPanelNarrow = "mx-auto w-full max-w-[min(22rem,calc(100%-0.5rem))]";
export const lnwOverlayPanelDefault = "mx-auto w-full max-w-[min(24rem,calc(100%-0.5rem))]";
export const lnwOverlayPanelWide = "mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]";
/** Content-width shell — needs `lnw-overlay-panel--fit` (globals) so overlay flex centering wins over panel `width: 100%`. */
export const lnwOverlayPanelFit =
  "lnw-overlay-panel--fit mx-auto w-fit max-w-[calc(100%-0.5rem)]";

type DismissibleOverlayProps = {
  open: boolean;
  onDismiss: () => void;
  children: ReactNode;
  /** Extra classes on the content shell (not the scrim). */
  contentClassName?: string;
  align?: "center" | "bottom";
  zIndexClass?: string;
  dismissOnEscape?: boolean;
  dismissOnScrim?: boolean;
};

export function DismissibleOverlay({
  open,
  onDismiss,
  children,
  contentClassName = "",
  align = "center",
  zIndexClass = "z-[100]",
  dismissOnEscape = true,
  dismissOnScrim = true,
}: DismissibleOverlayProps) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && dismissOnEscape) onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [dismissOnEscape, onDismiss, open]);

  if (!mounted) return null;

  const alignClass =
    align === "bottom"
      ? "items-end justify-center pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center sm:pb-0"
      : "items-center justify-center max-md:pb-[calc(5.75rem+0.5rem+env(safe-area-inset-bottom,0px))]";

  const panelEnter = reduce ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.992, y: 4 };
  const panelAnimate = { opacity: 1, scale: 1, y: 0 };
  const panelExit = reduce ? { opacity: 0 } : { opacity: 0, scale: 0.994, y: 3 };

  return createPortal(
    <AnimatePresence initial={false}>
      {open ? (
        <m.div
          key="lnw-overlay"
          data-lnw-overlay=""
          className={`fixed inset-0 ${zIndexClass} flex p-2 sm:p-4 ${alignClass}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={reduce ? { duration: 0 } : lnwFadeScrim}
        >
          <m.button
            type="button"
            aria-label="หุบ"
            className={`absolute inset-0 cursor-default bg-ink/45 backdrop-blur-sm ${focusRing}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduce ? { duration: 0 } : lnwFadeScrim}
            onClick={() => {
              if (dismissOnScrim) onDismiss();
            }}
          />
          <m.div
            data-lnw-overlay-panel=""
            className={`lnw-overlay-panel relative z-10 min-w-0 outline-none ${contentClassName || lnwOverlayPanelDefault}`}
            initial={panelEnter}
            animate={panelAnimate}
            exit={panelExit}
            transition={reduce ? { duration: 0 } : lnwSpringOverlay}
          >
            {children}
          </m.div>
        </m.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}