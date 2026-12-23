"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEventHandler,
} from "react";
import { createPortal } from "react-dom";
import { FixedPopoverMotion } from "@/components/popover-motion";
import { TextInput } from "@/components/ui";

export const sheetSuggestAreaClass =
  "glass-chip min-h-12 w-full rounded-xl px-3 py-2 text-base text-ink outline-none focus:border-emerald/40 focus:ring-2 focus:ring-emerald/15";

/** โซนคลิกลูกศร combobox — สอดคล้อง padding-right 2.5rem ของ .glass-combobox-field */
const COMBOBOX_CARET_HIT_PX = 40;

function comboboxCaretHit(target: HTMLElement, clientX: number): boolean {
  const rect = target.getBoundingClientRect();
  return clientX >= rect.right - COMBOBOX_CARET_HIT_PX;
}

export function SheetSuggest<T extends { name: string }>({
  value,
  options,
  groups,
  disabled,
  onChange,
  onPick,
  multiline = false,
  rows = 1,
  optionKey,
  optionDetail,
  optionSearchText,
  inputId,
  inputName,
  autoComplete = "off",
  role = "combobox",
  comboboxCaret = false,
  inputClassName,
  inputMode,
  maxLength,
  placeholder,
  onBlur,
  onKeyDown,
}: {
  value: string;
  options: T[];
  groups?: { label: string; options: T[] }[];
  disabled?: boolean;
  onChange: (value: string) => void;
  onPick: (option: T) => void;
  onBlur?: () => void;
  multiline?: boolean;
  rows?: number;
  optionKey?: (option: T) => string;
  optionDetail?: (option: T) => string;
  optionSearchText?: (option: T) => string;
  inputId?: string;
  inputName?: string;
  autoComplete?: string;
  role?: "combobox" | "search";
  comboboxCaret?: boolean;
  inputClassName?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  maxLength?: number;
  placeholder?: string;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>;
}) {
  const [open, setOpen] = useState(false);
  const [browseAll, setBrowseAll] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [menuAt, setMenuAt] = useState<{ top: number; left: number; width: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const query = value.trim().toLowerCase();
  const shown = useMemo(() => {
    const match = (item: T) => {
      if (browseAll || query.length === 0) return true;
      const hay = (optionSearchText?.(item) ?? item.name).toLowerCase();
      return hay.includes(query);
    };
    const sections = groups
      ? groups
          .map((group) => ({ label: group.label, options: group.options.filter(match).slice(0, 8) }))
          .filter((group) => group.options.length > 0)
      : open
        ? [{ label: "", options: options.filter(match).slice(0, 12) }]
        : [];
    return open ? sections : [];
  }, [browseAll, groups, open, optionSearchText, options, query]);
  const shownRef = useRef(shown);
  useLayoutEffect(() => {
    shownRef.current = shown;
  }, [shown]);

  const alignMenu = useCallback(() => {
    const anchor = rootRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const gap = 4;
    const count = shownRef.current.reduce((total, group) => total + group.options.length, 0) || 1;
    const height = menuRef.current?.offsetHeight || Math.min(288, 16 + count * 44);
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openAbove = height > spaceBelow && spaceAbove >= height;
    const top = openAbove ? Math.max(8, rect.top - height - gap) : rect.bottom + gap;
    const next = {
      top: Math.round(top),
      left: Math.round(rect.left),
      width: Math.round(rect.width),
    };
    setMenuAt((prev) => {
      if (prev && prev.top === next.top && prev.left === next.left && prev.width === next.width) return prev;
      return next;
    });
  }, []);

  function reveal() {
    if (!disabled) {
      setOpen(true);
      requestAnimationFrame(() => alignMenu());
    }
  }

  const dismissUnlessMenuFocus = useCallback((target: Node | null) => {
    if (target && rootRef.current?.contains(target)) return;
    if (target && menuRef.current?.contains(target)) return;
    setOpen(false);
  }, []);

  function handleFieldBlur(event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const related = event.relatedTarget as Node | null;
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && rootRef.current?.contains(active)) return;
      if (active && menuRef.current?.contains(active)) return;
      if (related && menuRef.current?.contains(related)) return;
      setOpen(false);
    });
    onBlur?.();
  }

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
    if (open) return;
    queueMicrotask(() => setBrowseAll(false));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      dismissUnlessMenuFocus(event.target as Node);
    }
    function onScroll(event: Event) {
      dismissUnlessMenuFocus(event.target as Node);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      event.preventDefault();
      event.stopPropagation();
    }
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("scroll", onScroll, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [dismissUnlessMenuFocus, open]);

  const listbox =
    shown.some((group) => group.options.length > 0) ? (
      <ul
        ref={menuRef}
        id={inputId ? `${inputId}-listbox` : undefined}
        role="listbox"
        className="max-h-72 w-full overflow-auto rounded-2xl border border-[var(--line)] bg-white p-1.5 shadow-lg"
      >
        {shown.map((group) => (
          <li key={group.label || "all"} className="mb-1 last:mb-0">
            {group.label ? <p className="px-2 py-1 text-xs text-muted">{group.label}</p> : null}
            <ul className="space-y-0.5">
              {group.options.map((item) => (
                <li key={optionKey ? optionKey(item) : item.name}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={item.name.trim() === value.trim()}
                    className={`flex min-h-11 w-full flex-col items-start justify-center rounded-xl px-3 py-1.5 text-left text-sm hover:bg-[var(--tone-positive-bg)] ${
                      item.name.trim() === value.trim() ? "bg-[var(--tone-positive-bg)]" : ""
                    }`}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      onPick(item);
                      setOpen(false);
                    }}
                  >
                    <span className="text-sm text-ink">{item.name}</span>
                    {optionDetail?.(item)?.trim() ? (
                      <span className="text-xs text-muted">{optionDetail(item)}</span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    ) : null;

  return (
    <div ref={rootRef} className="relative w-full">
      {multiline ? (
        <textarea
          className={sheetSuggestAreaClass}
          rows={rows}
          value={value}
          disabled={disabled}
          onFocus={reveal}
          onClick={reveal}
          onChange={(event) => {
            onChange(event.target.value);
            if (!disabled) {
              setOpen(true);
              requestAnimationFrame(() => alignMenu());
            }
          }}
          onBlur={handleFieldBlur}
        />
      ) : (
        <TextInput
          id={inputId}
          name={inputName}
          className={[comboboxCaret ? "glass-combobox-field" : "", inputClassName].filter(Boolean).join(" ") || undefined}
          role={role}
          autoComplete={autoComplete}
          aria-expanded={open}
          aria-controls={inputId ? `${inputId}-listbox` : undefined}
          aria-autocomplete="list"
          value={value}
          disabled={disabled}
          inputMode={inputMode}
          maxLength={maxLength}
          placeholder={placeholder}
          onFocus={reveal}
          onPointerDown={(event) => {
            if (comboboxCaret && comboboxCaretHit(event.currentTarget, event.clientX)) {
              setBrowseAll(true);
            }
          }}
          onClick={(event) => {
            if (comboboxCaret && comboboxCaretHit(event.currentTarget, event.clientX)) {
              setBrowseAll(true);
            }
            reveal();
          }}
          onChange={(event) => {
            setBrowseAll(false);
            onChange(event.target.value);
            if (!disabled) {
              setOpen(true);
              requestAnimationFrame(() => alignMenu());
            }
          }}
          onBlur={handleFieldBlur}
          onKeyDown={(event) => {
            if (comboboxCaret && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
              setBrowseAll(true);
              if (!open) reveal();
            }
            onKeyDown?.(event);
          }}
        />
      )}
      {portalReady && menuAt && listbox
        ? createPortal(
            <FixedPopoverMotion
              show={open}
              motionKey={inputId ? `${inputId}-suggest` : "sheet-suggest"}
              className="fixed z-[140]"
              style={{ top: menuAt.top, left: menuAt.left, width: menuAt.width }}
            >
              {listbox}
            </FixedPopoverMotion>,
            document.body,
          )
        : null}
    </div>
  );
}