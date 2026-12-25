"use client";

import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { lnwFadeScrim, lnwTweenOverlay, lnwTweenOverlayExit } from "@/components/motion-provider";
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

function useVisualViewportFixedBox(active: boolean): CSSProperties | undefined {
  const [box, setBox] = useState<CSSProperties | undefined>(undefined);

  useLayoutEffect(() => {
    if (!active) {
      queueMicrotask(() => setBox(undefined));
      return;
    }
    const apply = () => {
      const vv = window.visualViewport;
      if (!vv) {
        setBox(undefined);
        return;
      }
      setBox({
        top: vv.offsetTop,
        left: vv.offsetLeft,
        width: vv.width,
        height: vv.height,
        right: "auto",
        bottom: "auto",
      });
    };
    apply();
    const vv = window.visualViewport;
    vv?.addEventListener("resize", apply);
    vv?.addEventListener("scroll", apply);
    window.addEventListener("resize", apply);
    return () => {
      vv?.removeEventListener("resize", apply);
      vv?.removeEventListener("scroll", apply);
      window.removeEventListener("resize", apply);
    };
  }, [active]);

  return box;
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
  /** Mobile center overlays reserve space above the liquid nav; turn off for compact full-viewport centering (e.g. QR). */
  reserveMobileNav?: boolean;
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
  reserveMobileNav = true,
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

  const viewportCenter = !reserveMobileNav && align === "center";
  const viewportBox = useVisualViewportFixedBox(open && viewportCenter);

  if (!mounted) return null;

  const alignClass =
    align === "bottom"
      ? "items-end justify-center pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center sm:pb-0"
      : reserveMobileNav
        ? "items-center justify-center max-md:pb-[calc(5.75rem+0.5rem+env(safe-area-inset-bottom,0px))]"
        : "items-center justify-center";

  const shellClass = `flex p-2 sm:p-4 ${alignClass}`;

  const panelEnter = reduce ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.97, y: 10 };
  const panelAnimate = { opacity: 1, scale: 1, y: 0 };
  const panelExit = reduce
    ? { opacity: 0, scale: 1, y: 0 }
    : { opacity: 0, scale: 0.98, y: 6, transition: lnwTweenOverlayExit };

  const scrim = (
    <m.button
      type="button"
      aria-label="หุบ"
      className={`lnw-overlay-scrim absolute inset-0 cursor-default bg-transparent ${focusRing}`}
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={reduce ? { duration: 0 } : lnwFadeScrim}
      onClick={() => {
        if (dismissOnScrim) onDismiss();
      }}
    />
  );

  const panelShell = (
    <m.div
      data-lnw-overlay-panel=""
      className={`lnw-overlay-panel relative z-10 min-w-0 outline-none ${contentClassName || lnwOverlayPanelDefault}`}
      initial={panelEnter}
      animate={panelAnimate}
      exit={panelExit}
      transition={reduce ? { duration: 0 } : lnwTweenOverlay}
    >
      {children}
    </m.div>
  );

  return createPortal(
    <AnimatePresence initial={false} onExitComplete={onExitComplete}>
      {open ? (
        <m.div
          key="lnw-overlay"
          data-lnw-overlay=""
          {...(viewportCenter ? { "data-lnw-overlay-viewport-center": "" } : {})}
          className={`fixed inset-0 ${zIndexClass} ${viewportCenter ? "" : shellClass}`}
          initial={false}
          animate={{ opacity: 1 }}
          exit={{ opacity: 1 }}
          transition={reduce ? { duration: 0 } : lnwTweenOverlay}
        >
          {scrim}
          {viewportCenter ? (
            <div
              className={`pointer-events-none fixed grid place-items-center p-2 pt-[max(0.5rem,env(safe-area-inset-top,0px))] pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] ${viewportBox ? "" : "inset-0"}`}
              style={viewportBox}
            >
              <div className="pointer-events-auto min-w-0">{panelShell}</div>
            </div>
          ) : (
            panelShell
          )}
        </m.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}