"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { FixedPopoverMotion } from "@/components/popover-motion";
import { glassHintPosition, pointerInsideBox } from "@/lib/glass-hint-position";

export const glassHintTooltipClass = "glass-hint-tooltip";
/** Wider card tooltip for formulas and multi-line hints (project expense calc). */
export const glassHintFormulaTooltipClass = "glass-hint-tooltip--formula";

/** True when `ref` text is visually clipped (single-line or line-clamp). */
export function useTextOverflow(
  ref: RefObject<HTMLElement | null>,
  text: string,
  multiline = false,
) {
  const [overflows, setOverflows] = useState(false);
  const measure = useCallback(() => {
    const el = ref.current;
    const full = text.trim();
    if (!el || !full) {
      setOverflows(false);
      return;
    }
    setOverflows(
      multiline
        ? el.scrollHeight > el.clientHeight + 1
        : el.scrollWidth > el.clientWidth + 1,
    );
  }, [multiline, ref, text]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure, ref]);

  return overflows;
}

/** Truncated label/value — glass pill only when text is clipped. */
export function GlassHintTruncated({
  text,
  className = "",
  multiline = false,
  wrapperClassName = "block min-w-0 max-w-full",
  children,
}: {
  text: string;
  className?: string;
  multiline?: boolean;
  wrapperClassName?: string;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const hint = text.trim();
  const overflows = useTextOverflow(ref, hint, multiline);
  return (
    <GlassHint hint={hint} showHint={overflows && Boolean(hint)} wrapperClassName={wrapperClassName}>
      <span ref={ref} className={className}>
        {children ?? text}
      </span>
    </GlassHint>
  );
}

function anchorMenuOpen(anchor: HTMLElement | null): boolean {
  return Boolean(anchor?.querySelector('[aria-expanded="true"]'));
}

/** Hover-only hint label (fine pointer) — portaled; ปิดเมื่อตัวชี้ออกจากไอคอน เปิดเมนู คลิก หรือเลื่อนหน้าจอ */
export function GlassHint({
  hint,
  hintContent,
  children,
  hintClassName = "",
  showHint = true,
  wrapperClassName = "",
}: {
  hint: string;
  /** Rich tooltip body; `hint` stays for accessibility / fallback string. */
  hintContent?: ReactNode;
  children: ReactNode;
  hintClassName?: string;
  /** Hide the hover label while keeping aria on the trigger (e.g. busy state). */
  showHint?: boolean;
  wrapperClassName?: string;
}) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const [portalReady, setPortalReady] = useState(false);
  const hoverCapable = useRef(true);

  useEffect(() => {
    queueMicrotask(() => { setPortalReady(true); });
    hoverCapable.current = window.matchMedia("(hover: hover)").matches;
  }, []);

  const align = useCallback(() => {
    const anchor = anchorRef.current;
    const tip = tipRef.current;
    if (!anchor || !tip) return;
    const tipBox = tip.getBoundingClientRect();
    setAt(glassHintPosition(anchor.getBoundingClientRect(), { width: tipBox.width, height: tipBox.height }));
  }, []);

  useLayoutEffect(() => {
    if (!visible || !showHint) return;
    align();
  }, [align, hint, showHint, visible]);

  const hide = useCallback(() => setVisible(false), []);
  const show = useCallback(() => {
    if (!hoverCapable.current || !showHint || !hint.trim()) return;
    if (anchorMenuOpen(anchorRef.current)) return;
    setVisible(true);
  }, [hint, showHint]);

  useEffect(() => {
    if (!visible) return;
    const anchor = anchorRef.current;
    const onPointerMove = (event: PointerEvent) => {
      if (!anchor) return;
      if (!pointerInsideBox(anchor.getBoundingClientRect(), event.clientX, event.clientY)) hide();
      else if (anchorMenuOpen(anchor)) hide();
    };
    const dismiss = () => hide();
    window.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerdown", dismiss, true);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    const menuWatch = anchor
      ? new MutationObserver(() => {
          if (anchorMenuOpen(anchor)) hide();
        })
      : null;
    menuWatch?.observe(anchor!, { attributes: true, subtree: true, attributeFilter: ["aria-expanded"] });
    if (anchorMenuOpen(anchor)) hide();
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerdown", dismiss, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
      menuWatch?.disconnect();
    };
  }, [hide, visible]);

  return (
    <>
      <span
        ref={anchorRef}
        className={(wrapperClassName || "relative inline-flex shrink-0").trim()}
        onMouseEnter={show}
        onMouseLeave={hide}
      >
        {children}
      </span>
      {portalReady
        ? createPortal(
            <FixedPopoverMotion
              show={visible && showHint}
              motionKey="glass-hint"
              className="fixed z-[200]"
              style={
                at
                  ? { top: at.top, left: at.left }
                  : { top: -10_000, left: 0, visibility: "hidden" as const }
              }
            >
              <span
                ref={tipRef}
                role="tooltip"
                className={`${glassHintTooltipClass} glass-hint-tooltip--open ${hintClassName}`.trim()}
              >
                {hintContent ?? hint}
              </span>
            </FixedPopoverMotion>,
            document.body,
          )
        : null}
    </>
  );
}