"use client";

import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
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

let bodyScrollLockDepth = 0;
let bodyScrollLockPrevOverflow = "";

function acquireBodyScrollLock() {
  if (bodyScrollLockDepth === 0) {
    bodyScrollLockPrevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  bodyScrollLockDepth += 1;
}

function releaseBodyScrollLock() {
  if (bodyScrollLockDepth <= 0) return;
  bodyScrollLockDepth -= 1;
  if (bodyScrollLockDepth === 0) {
    document.body.style.overflow = bodyScrollLockPrevOverflow;
    bodyScrollLockPrevOverflow = "";
  }
}

/** ถ้าไม่มี overlay ในหน้าแต่ body ยังถูกล็อก — ปลดค้างจาก session ก่อนหน้า */
export function reconcileBodyScrollLock() {
  if (bodyScrollLockDepth > 0) return;
  if (document.querySelector("[data-lnw-overlay]")) return;
  document.body.style.removeProperty("overflow");
}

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
  /** Runs after exit animation when `open` is false. */
  onExitComplete?: () => void;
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
  onExitComplete,
}: DismissibleOverlayProps) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const reduce = useReducedMotion();
  const openRef = useRef(open);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    acquireBodyScrollLock();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && dismissOnEscape && openRef.current) onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      releaseBodyScrollLock();
      window.removeEventListener("keydown", onKey);
    };
  }, [dismissOnEscape, onDismiss, open]);

  if (!mounted) return null;

  const alignClass =
    align === "bottom"
      ? "items-end justify-center pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center sm:pb-0"
      : "items-center justify-center max-md:pb-[calc(5.75rem+0.5rem+env(safe-area-inset-bottom,0px))]";

  const panelEnter = reduce ? { scale: 1, y: 0 } : { scale: 0.992, y: 4 };
  const panelAnimate = { scale: 1, y: 0 };
  const panelExit = reduce ? { scale: 1, y: 0 } : { scale: 0.994, y: 3 };

  return createPortal(
    <AnimatePresence initial={false} onExitComplete={onExitComplete}>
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
          <button
            type="button"
            aria-label="หุบ"
            className={`absolute inset-0 cursor-default bg-ink/45 backdrop-blur-sm ${focusRing}`}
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