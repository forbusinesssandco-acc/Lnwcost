"use client";

import { useEffect, useId, useRef, useState } from "react";
import { GlassHint } from "@/components/glass-hint";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { focusRing } from "@/components/ui";
import { matchThaiBank, THAI_BANKS, type ThaiBank } from "@/constants/thai-banks";

function BankMark({ bank, size = "md" }: { bank?: ThaiBank; size?: "md" | "sm" }) {
  const box = size === "sm" ? "size-6" : "size-7";
  if (!bank) {
    return (
      <span className={`inline-flex ${box} items-center justify-center rounded-md border border-[var(--line)] text-muted`}>
        <LucideGlyph icon={UiIcons.building} size={14} />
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
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = matchThaiBank(value);

  useEffect(() => {
    if (!open) return;
    function onDoc(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <GlassHint hint="เลือกธนาคาร" wrapperClassName="shrink-0">
        <button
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
            className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      </GlassHint>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="รายชื่อธนาคาร"
          className="absolute top-[calc(100%+0.25rem)] left-0 z-30 max-h-64 w-[min(18rem,70vw)] overflow-auto rounded-xl border border-[var(--line)] bg-white p-1 shadow-lg"
        >
          {THAI_BANKS.map((bank) => {
            const selected = current?.code === bank.code;
            return (
              <li key={bank.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm text-ink touch-manipulation ${
                    selected ? "bg-[var(--tone-positive-bg)]" : "hover:bg-[var(--pastel-mint-soft)]"
                  }`}
                  onClick={() => {
                    onPick(bank.name);
                    setOpen(false);
                  }}
                >
                  <BankMark bank={bank} size="sm" />
                  <span className="min-w-0 flex-1 truncate">{bank.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
