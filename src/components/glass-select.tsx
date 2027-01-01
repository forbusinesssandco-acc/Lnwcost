"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FixedPopoverMotion } from "@/components/popover-motion";
import { LucideGlyph, type LucideIcon } from "@/components/icons";
import { sheetSuggestAreaClass } from "@/components/sheet-suggest";
import { focusRing } from "@/components/ui";

export type GlassSelectOption = {
  value: string;
  label: string;
  detail?: string;
  disabled?: boolean;
};

const menuClass =
  "max-h-72 w-full overflow-auto rounded-2xl border border-[var(--line)] bg-white p-1.5 shadow-lg";

function optionClass(selected: boolean, disabled: boolean): string {
  const base = "flex min-h-11 w-full flex-col items-start justify-center rounded-xl px-3 py-1.5 text-left text-sm";
  if (disabled) return `${base} cursor-not-allowed opacity-45`;
  if (selected) return `${base} bg-[var(--tone-positive-bg)] text-ink`;
  return `${base} text-ink hover:bg-[var(--tone-positive-bg)]`;
}

export function GlassSelect({
  value,
  options,
  onChange,
  disabled,
  id,
  placeholder = "เลือก…",
  "aria-label": ariaLabel,
  className = "",
  menuMinWidth,
  icon,
  emptyMenuMessage,
  triggerLabel,
}: {
  value: string;
  options: GlassSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  id?: string;
  placeholder?: string;
  "aria-label"?: string;
  className?: string;
  /** ความกว้างขั้นต่ำของเมนู (px) — ไม่บีบข้อความตามความกว้างปุ่ม */
  menuMinWidth?: number;
  /** ปุ่มไอคอนอย่างเดียว (ไม่ใช้ชิป combobox) */
  icon?: LucideIcon;
  /** เมื่อ options ว่าง — ข้อความในเมนูแทนรายการ */
  emptyMenuMessage?: string;
  /** ข้อความบนปุ่มเมื่อ value ไม่อยู่ใน options (เช่น ยังโหลดหรือไม่มีข้อมูล) */
  triggerLabel?: string;
}) {
  const autoId = useId();
  const listboxId = `${id ?? autoId}-listbox`;
  const [open, setOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [menuAt, setMenuAt] = useState<{ top: number; left: number; width: number } | null>(null);
  const rootRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const selected = options.find((option) => option.value === value);
  const compactChip = className.includes("doc-rule-compact");
  const smChip = className.includes("glass-select-sm");
  const iconTrigger = Boolean(icon);
  const triggerClass = iconTrigger
    ? `glass-btn glass-btn-quiet spring flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl touch-manipulation disabled:opacity-45 ${focusRing} ${className}`
    : `${sheetSuggestAreaClass} glass-combobox-field flex w-full cursor-pointer items-center text-left ${focusRing} ${className}`;

  const alignMenu = useCallback(() => {
    const anchor = rootRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const gap = 4;
    const count = Math.min(Math.max(options.length, emptyMenuMessage ? 1 : 0), 12);
    const height = menuRef.current?.offsetHeight || Math.min(288, 16 + count * 44);
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openAbove = height > spaceBelow && spaceAbove >= height;
    const top = openAbove ? Math.max(8, rect.top - height - gap) : rect.bottom + gap;
    const width = Math.round(Math.max(rect.width, menuMinWidth ?? 0));
    setMenuAt({
      top: Math.round(top),
      left: Math.round(rect.left),
      width,
    });
  }, [emptyMenuMessage, menuMinWidth, options.length]);

  useEffect(() => {
    queueMicrotask(() => { setPortalReady(true); });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    alignMenu();
    const frame = requestAnimationFrame(() => alignMenu());
    return () => cancelAnimationFrame(frame);
  }, [alignMenu, open, value]);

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

  const reveal = () => {
    if (!disabled) {
      setOpen(true);
      requestAnimationFrame(() => alignMenu());
    }
  };

  const listbox = (
    <ul ref={menuRef} id={listboxId} role="listbox" className={menuClass}>
      {options.length === 0 && emptyMenuMessage ? (
        <li className="px-3 py-3 text-sm leading-normal text-muted" role="presentation">
          {emptyMenuMessage}
        </li>
      ) : null}
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <li key={option.value || "__empty"}>
            <button
              type="button"
              role="option"
              aria-selected={isSelected}
              disabled={option.disabled}
              className={optionClass(isSelected, Boolean(option.disabled))}
              onMouseDown={(event) => {
                event.preventDefault();
                if (option.disabled) return;
                onChange(option.value);
                setOpen(false);
              }}
            >
              <span className="whitespace-nowrap">{option.label}</span>
              {option.detail ? <span className="text-xs text-muted">{option.detail}</span> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <button
        ref={rootRef}
        type="button"
        id={id}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        className={triggerClass}
        onClick={() => (open ? setOpen(false) : reveal())}
      >
        {iconTrigger && icon ? (
          <LucideGlyph icon={icon} size={18} />
        ) : (
          <span
            className={`min-w-0 flex-1 ${
              compactChip
                ? "whitespace-nowrap text-xs leading-[1.25rem]"
                : smChip
                  ? "truncate text-sm leading-normal"
                  : "truncate text-base leading-normal"
            }`}
          >
            {selected?.label ?? triggerLabel ?? placeholder}
          </span>
        )}
      </button>
      {portalReady && menuAt
        ? createPortal(
            <FixedPopoverMotion
              show={open}
              motionKey="glass-select-menu"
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