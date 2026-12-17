"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GlassHint } from "@/components/glass-hint";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { FixedPopoverMotion } from "@/components/popover-motion";
import { focusRing } from "@/components/ui";
import {
  calcFromField,
  calcPress,
  calcReadout,
  placeBesideAnchor,
  readPlacementFrame,
  type CalcKey,
} from "@/lib/field-calculator";

const KEYS: { key: CalcKey; label: string; span?: number; op?: boolean; equals?: boolean }[] = [
  { key: "7", label: "7" },
  { key: "8", label: "8" },
  { key: "9", label: "9" },
  { key: "÷", label: "÷", op: true },
  { key: "4", label: "4" },
  { key: "5", label: "5" },
  { key: "6", label: "6" },
  { key: "×", label: "×", op: true },
  { key: "1", label: "1" },
  { key: "2", label: "2" },
  { key: "3", label: "3" },
  { key: "−", label: "−", op: true },
  { key: "0", label: "0" },
  { key: ".", label: "." },
  { key: "⌫", label: "ลบหลัก" },
  { key: "+", label: "+", op: true },
  { key: "C", label: "ล้าง" },
  { key: "=", label: "เท่ากับ", span: 2, equals: true },
];

const keypadKeys = KEYS.filter((item) => item.key !== "C" && item.key !== "=");
const footerKeys = KEYS.filter((item) => item.key === "C" || item.key === "=");

function calcKeyClass(item: (typeof KEYS)[number]): string {
  const base = `glass-btn num flex min-h-11 w-full items-center justify-center rounded-xl text-base touch-manipulation ${focusRing}`;
  const span = item.span === 2 ? "col-span-2" : "";
  if (item.key === "C") {
    return `${base} ${span} tone-surface tone-surface--neutral text-ink`;
  }
  if (item.equals) {
    return `${base} ${span} tone-surface tone-surface--positive glass-btn-confirm`;
  }
  if (item.op) {
    return `${base} ${span} text-muted`;
  }
  if (item.key === "⌫") {
    return `${base} ${span} border border-[var(--line)] bg-[var(--glass-fill-subtle)] text-ink`;
  }
  return `${base} ${span} border border-[var(--line)] bg-white text-ink shadow-[0_1px_2px_rgba(58,82,120,0.08)]`;
}

function keyFromEvent(event: KeyboardEvent): CalcKey | null {
  if (event.key >= "0" && event.key <= "9") return event.key as CalcKey;
  if (event.key === "." || event.key === ",") return ".";
  if (event.key === "Enter" || event.key === "=") return "=";
  if (event.key === "Backspace") return "⌫";
  if (event.key === "+") return "+";
  if (event.key === "-") return "−";
  if (event.key === "*" || event.key === "x" || event.key === "X") return "×";
  if (event.key === "/") return "÷";
  if (event.key === "Escape") return null;
  if (event.key === "Delete" || event.key === "c" || event.key === "C") return "C";
  return null;
}

export function FieldCalculator({
  anchor,
  seed,
  onClose,
  onCommit,
}: {
  anchor: HTMLElement;
  seed: string;
  onClose: () => void;
  onCommit: (value: string) => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [model, setModel] = useState(() => calcFromField(seed));
  const [at, setAt] = useState(() =>
    placeBesideAnchor(
      anchor.getBoundingClientRect(),
      { width: 248, height: 312 },
      readPlacementFrame(),
    ),
  );
  const [portalReady, setPortalReady] = useState(false);
  const [show, setShow] = useState(true);
  const readout = calcReadout(model);
  const dismiss = () => setShow(false);

  useEffect(() => {
    queueMicrotask(() => { setPortalReady(true); });
  }, []);

  useLayoutEffect(() => {
    const place = () => {
      const panel = panelRef.current;
      if (!panel || !anchor.isConnected) return;
      const rect = anchor.getBoundingClientRect();
      setAt(
        placeBesideAnchor(
          rect,
          { width: panel.offsetWidth, height: panel.offsetHeight },
          readPlacementFrame(),
        ),
      );
    };
    place();
    const frame = requestAnimationFrame(place);
    const vv = window.visualViewport;
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    vv?.addEventListener("resize", place);
    vv?.addEventListener("scroll", place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      vv?.removeEventListener("resize", place);
      vv?.removeEventListener("scroll", place);
    };
  }, [anchor]);

  useEffect(() => {
    if (!portalReady) return;
    panelRef.current?.focus({ preventScroll: true });
  }, [portalReady]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
        event.preventDefault();
        dismiss();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (anchor.contains(target)) return;
      if (target instanceof Element && target.closest("[data-qc-calc-trigger]")) return;
      dismiss();
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [anchor]);

  function press(key: CalcKey) {
    const next = calcPress(model, key);
    setModel(next.model);
    if (next.commit) {
      onCommit(next.commit);
      dismiss();
    }
  }

  const panel = (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="เครื่องคิดเลข"
      tabIndex={-1}
      className="w-[min(15.5rem,calc(100vw-1rem))] rounded-2xl border border-[var(--line)] bg-white px-3 py-2.5 shadow-lg outline-none"
      onKeyDown={(event) => {
        const key = keyFromEvent(event.nativeEvent);
        if (!key) return;
        event.preventDefault();
        press(key);
      }}
    >
      <div
        className="tone-surface tone-surface--neutral mb-2 flex min-h-[3.25rem] flex-col justify-center rounded-xl px-3 py-1.5 text-right"
        aria-live="polite"
      >
        <div className="num min-h-4 truncate text-xs text-muted">{readout.pending}</div>
        <div className="num truncate text-lg text-ink">{readout.value}</div>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {keypadKeys.map((item) => {
          const keyBtn = (
            <button
              type="button"
              aria-label={item.label}
              className={calcKeyClass(item)}
              onClick={() => press(item.key)}
            >
              {item.key === "⌫" ? (
                <LucideGlyph icon={UiIcons.backspace} size={18} />
              ) : (
                item.label
              )}
            </button>
          );
          return item.key === "⌫" ? (
            <GlassHint key={item.key} hint="ลบตัวเลข" wrapperClassName="flex w-full min-h-11">
              {keyBtn}
            </GlassHint>
          ) : (
            <span key={item.key} className="flex min-h-11 w-full">
              {keyBtn}
            </span>
          );
        })}
        <button
          type="button"
          aria-label="ปิด"
          title="ปิด"
          className={`glass-btn flex min-h-11 w-full min-w-11 items-center justify-center rounded-xl touch-manipulation ${focusRing} tone-surface tone-surface--danger glass-btn-danger`}
          onClick={dismiss}
        >
          <LucideGlyph icon={UiIcons.close} size={20} />
        </button>
        {footerKeys.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-label={item.label}
            className={calcKeyClass(item)}
            onClick={() => press(item.key)}
          >
            <span className="glass-btn-label">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );

  if (!portalReady) return null;
  return createPortal(
    <FixedPopoverMotion
      show={show}
      motionKey="field-calculator"
      className="fixed z-[140]"
      style={{ top: at.top, left: at.left }}
      onExitComplete={onClose}
    >
      {panel}
    </FixedPopoverMotion>,
    document.body,
  );
}
