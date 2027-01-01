"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Palette } from "lucide-react";
import { LucideGlyph } from "@/components/icons";
import { FixedPopoverMotion } from "@/components/popover-motion";
import { GlassHintIconButton, focusRing } from "@/components/ui";
import {
  WORK_STATUS_CARD_TONE_LABELS,
  WORK_STATUS_CARD_TONES,
  type WorkStatusCardTone,
} from "@/lib/work-status-card-tone";

export function WorkStatusTonePicker({
  tone,
  ariaName,
  onChange,
}: {
  tone: WorkStatusCardTone;
  ariaName: string;
  onChange: (tone: WorkStatusCardTone) => void;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [menuAt, setMenuAt] = useState<{ top: number; left: number } | null>(null);

  const alignMenu = useCallback(() => {
    const anchor = rootRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const gap = 4;
    const width = menuRef.current?.offsetWidth ?? 176;
    const height = menuRef.current?.offsetHeight ?? 96;
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const openAbove = height + gap > spaceBelow && rect.top - 8 >= height + gap;
    const top = openAbove ? rect.top - height - gap : rect.bottom + gap;
    let left = rect.right - width;
    left = Math.min(Math.max(8, left), window.innerWidth - width - 8);
    setMenuAt({ top: Math.round(top), left: Math.round(left) });
  }, []);

  useEffect(() => {
    queueMicrotask(() => { setPortalReady(true); });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    alignMenu();
    const frame = requestAnimationFrame(() => alignMenu());
    return () => cancelAnimationFrame(frame);
  }, [alignMenu, open]);

  useEffect(() => {
    if (!open) return;
    const onRelayout = () => alignMenu();
    window.addEventListener("resize", onRelayout);
    window.addEventListener("scroll", onRelayout, true);
    return () => {
      window.removeEventListener("resize", onRelayout);
      window.removeEventListener("scroll", onRelayout, true);
    };
  }, [alignMenu, open]);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  const menu = (
    <div
      ref={menuRef}
      id={listId}
      role="listbox"
      aria-label="เลือกสีการ์ด"
      className="work-status-tone-menu rounded-2xl border border-[var(--line)] bg-white p-2 shadow-lg"
    >
      {WORK_STATUS_CARD_TONES.map((option) => (
        <button
          key={option}
          type="button"
          role="option"
          aria-selected={tone === option}
          aria-label={WORK_STATUS_CARD_TONE_LABELS[option]}
          className={`work-status-tone-swatch work-status-card--${option} ${focusRing}`}
          onMouseDown={(event) => {
            event.preventDefault();
            onChange(option);
            setOpen(false);
          }}
        />
      ))}
    </div>
  );

  return (
    <>
      <span ref={rootRef} className="relative inline-flex shrink-0">
        <GlassHintIconButton
          hint="เลือกสีการ์ด"
          ariaLabel={`เลือกสีการ์ด ${ariaName}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          className="!size-8 shrink-0 rounded-xl"
          onClick={() => setOpen((value) => !value)}
        >
          <LucideGlyph icon={Palette} size={16} />
        </GlassHintIconButton>
      </span>
      {portalReady && menuAt
        ? createPortal(
            <FixedPopoverMotion
              show={open}
              motionKey="work-status-tone-menu"
              className="fixed z-[140]"
              style={{ top: menuAt.top, left: menuAt.left }}
            >
              {menu}
            </FixedPopoverMotion>,
            document.body,
          )
        : null}
    </>
  );
}