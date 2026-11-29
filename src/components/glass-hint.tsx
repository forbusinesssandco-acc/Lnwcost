"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { glassHintPosition } from "@/lib/glass-hint-position";

export const glassHintTooltipClass = "glass-hint-tooltip";

/** Hover/focus hint label — portaled so overflow:hidden ancestors do not clip text. */
export function GlassHint({
  hint,
  children,
  hintClassName = "",
  showHint = true,
  wrapperClassName = "",
}: {
  hint: string;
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
    setPortalReady(true);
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

  useEffect(() => {
    if (!visible) return;
    const onRelayout = () => align();
    window.addEventListener("resize", onRelayout);
    window.addEventListener("scroll", onRelayout, true);
    return () => {
      window.removeEventListener("resize", onRelayout);
      window.removeEventListener("scroll", onRelayout, true);
    };
  }, [align, visible]);

  const show = () => {
    if (!hoverCapable.current || !showHint || !hint.trim()) return;
    setVisible(true);
  };
  const hide = () => setVisible(false);

  return (
    <>
      <span
        ref={anchorRef}
        className={`relative inline-flex shrink-0 ${wrapperClassName}`.trim()}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocusCapture={show}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) hide();
        }}
      >
        {children}
      </span>
      {portalReady && visible && showHint
        ? createPortal(
            <span
              ref={tipRef}
              role="tooltip"
              className={`${glassHintTooltipClass} glass-hint-tooltip--open ${hintClassName}`.trim()}
              style={
                at
                  ? { top: at.top, left: at.left }
                  : { top: -10_000, left: 0, visibility: "hidden" as const }
              }
            >
              {hint}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}