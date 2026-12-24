"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GlassHint } from "@/components/glass-hint";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { FixedPopoverMotion } from "@/components/popover-motion";
import { focusRing } from "@/components/ui";
import { matchThaiBank, THAI_BANKS, type ThaiBank } from "@/constants/thai-banks";

const CLEAR_LABEL = "ไม่ระบุ";

function BankMark({ bank, size = "md" }: { bank?: ThaiBank; size?: "md" | "sm" }) {
  const box = size === "sm" ? "size-6" : "size-7";
  if (!bank) {
    return (
      <span className={`inline-flex ${box} items-center justify-center text-muted`}>
        <LucideGlyph icon={UiIcons.landmark} size={16} strokeWidth={1} />
      </span>
    );
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- bank mark svg */}
      <img
        src={bank.icon}
        alt=""
        className={`${box} rounded-md object-contain`}
      />
    </>
  );
}

function optionClass(selected: boolean): string {
  return `flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm text-ink touch-manipulation ${
    selected ? "bg-[var(--tone-positive-bg)]" : "hover:bg-[var(--pastel-mint-soft)]"
  }`;
}

/** Picks a Thai bank; logo files are from casperstack/thai-banks-logo. */
export function ThaiBankPicker({
  value,
  onPick,
  disabled,
}: {
  value: string;
  onPick: (name: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [menuAt, setMenuAt] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const rootRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const current = matchThaiBank(value);
  const clearSelected = !current;

  const alignMenu = useCallback(() => {
    const anchor = rootRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const gap = 4;
    const cap = 256;
    const margin = 8;
    let spaceBelow = window.innerHeight - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const formFooter = anchor
      .closest("form.company-form-shell")
      ?.querySelector("footer.company-form-footer");
    if (formFooter) {
      const footerTop = formFooter.getBoundingClientRect().top;
      spaceBelow = Math.min(spaceBelow, footerTop - rect.bottom - gap);
    }
    const openAbove = spaceBelow < 96 && spaceAbove > spaceBelow;
    const maxHeight = Math.round(Math.min(cap, Math.max(0, (openAbove ? spaceAbove : spaceBelow) - gap)));
    const top = openAbove
      ? Math.max(8, rect.top - maxHeight - gap)
      : Math.round(rect.bottom + gap);
    setMenuAt({
      top,
      left: Math.round(rect.left),
      width: Math.round(Math.max(rect.width, 288)),
      maxHeight,
    });
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      setPortalReady(true);
    });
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
    return () => window.removeEventListener("resize", onRelayout);
  }, [alignMenu, open]);

  useEffect(() => {
    if (!open) return;
    function onDismissPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      const bankRow = rootRef.current?.closest(".flex.items-center.gap-2");
      if (
        bankRow?.contains(target) &&
        (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)
      ) {
        setOpen(false);
        return;
      }
      if (target instanceof Element && menuRef.current?.contains(target)) {
        if (target.closest('button[role="option"]')) return;
      }
      setOpen(false);
    }
    function onScroll(event: Event) {
      const el = event.target;
      if (el instanceof Node && menuRef.current?.contains(el)) return;
      setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    const form = rootRef.current?.closest("form.company-form-shell");
    document.addEventListener("pointerdown", onDismissPointer, true);
    form?.addEventListener("pointerdown", onDismissPointer as EventListener, true);
    window.addEventListener("scroll", onScroll, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDismissPointer, true);
      form?.removeEventListener("pointerdown", onDismissPointer as EventListener, true);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (name: string) => {
    onPick(name);
    setOpen(false);
  };

  const listbox = (
    <ul
      ref={menuRef}
      id={listId}
      role="listbox"
      aria-label="รายชื่อธนาคาร"
      className="overflow-auto rounded-xl border border-[var(--line)] bg-white p-1 shadow-lg"
      style={menuAt ? { maxHeight: menuAt.maxHeight } : undefined}
    >
      <li>
        <button
          type="button"
          role="option"
          aria-selected={clearSelected}
          className={optionClass(clearSelected)}
          onMouseDown={(event) => {
            event.preventDefault();
            pick("");
          }}
        >
          <BankMark size="sm" />
          <span className="min-w-0 flex-1 truncate">{CLEAR_LABEL}</span>
        </button>
      </li>
      {THAI_BANKS.map((bank) => {
        const selected = current?.code === bank.code;
        return (
          <li key={bank.code}>
            <button
              type="button"
              role="option"
              aria-selected={selected}
              className={optionClass(selected)}
              onMouseDown={(event) => {
                event.preventDefault();
                pick(bank.name);
              }}
            >
              <BankMark bank={bank} size="sm" />
              <span className="min-w-0 flex-1 truncate">{bank.name}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <GlassHint hint="เลือกธนาคาร" wrapperClassName="shrink-0">
        <button
          ref={rootRef}
          type="button"
          disabled={disabled}
          aria-label="เลือกธนาคาร"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          className={`glass-chip flex h-[2.375rem] w-[4.25rem] items-center justify-center gap-1 rounded-xl px-1.5 touch-manipulation disabled:opacity-45 ${focusRing}`}
          onClick={() => setOpen((next) => !next)}
        >
          <BankMark bank={current} />
          <LucideGlyph
            icon={UiIcons.chevronDown}
            size={14}
            className={`shrink-0 text-muted transition-transform duration-[var(--motion-pop-ms)] [transition-timing-function:var(--motion-ease-out)] ${open ? "rotate-180" : ""}`}
          />
        </button>
      </GlassHint>
      {portalReady && menuAt
        ? createPortal(
            <FixedPopoverMotion
              show={open}
              motionKey="thai-bank-picker-menu"
              className="fixed z-[140]"
              style={{ top: menuAt.top, left: menuAt.left, width: menuAt.width }}
            >
              {listbox}
            </FixedPopoverMotion>,
            document.body,
          )
        : null}
    </>
  );
}