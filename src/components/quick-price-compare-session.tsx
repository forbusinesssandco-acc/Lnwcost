"use client";

import { useCallback, useEffect, useState } from "react";
import { UiIcons } from "@/components/icons";
import { IconActionButton } from "@/components/ui-surface";
import type { QuickCompareRowInput } from "@/lib/quick-compare";

const STORAGE_KEY = "lnwcost:quick-compare:v2";
const STORAGE_KEY_LEGACY = "lnwcost:quick-compare:v1";
export const QUICK_COMPARE_OPEN_KEY = "lnwcost:quick-compare:open";
const OPEN_KEY = QUICK_COMPARE_OPEN_KEY;

function optionLetter(index: number): string {
  if (index >= 1 && index <= 26) return String.fromCharCode(64 + index);
  return String(index);
}

function newRow(index: number): QuickCompareRowInput {
  return {
    id: crypto.randomUUID(),
    name: optionLetter(index),
    totalPrice: "",
    quantity: "",
  };
}

function defaultRows(): QuickCompareRowInput[] {
  return [newRow(1), newRow(2), newRow(3)];
}

function migrateLegacyRowName(name: string, rowIndex: number): string {
  const trimmed = name.trim();
  const numbered = trimmed.match(/^ตัวเลือก\s*(\d+)$/);
  if (numbered) {
    const n = Number.parseInt(numbered[1]!, 10);
    if (n >= 1 && n <= 26) return optionLetter(n);
  }
  if (trimmed === "") return optionLetter(rowIndex);
  return name;
}

export type QuickCompareSession = {
  rows: QuickCompareRowInput[];
  groupName: string;
  addVatOnPromote?: boolean;
  /** ราคารวมในแถวรวม VAT แล้ว — สอดคล้องกับ addVatOnPromote หลังสลับโหมด */
  rowTotalsIncludeVat?: boolean;
};

function parseRowsPayload(data: unknown): QuickCompareRowInput[] | null {
  if (!Array.isArray(data)) return null;
  const rows = data
    .map((item, index) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      if (typeof row.id !== "string") return null;
      const nameRaw = typeof row.name === "string" ? row.name : "";
      return {
        id: row.id,
        name: migrateLegacyRowName(nameRaw, index + 1),
        totalPrice: typeof row.totalPrice === "string" ? row.totalPrice : "",
        quantity: typeof row.quantity === "string" ? row.quantity : "",
      } satisfies QuickCompareRowInput;
    })
    .filter((row): row is QuickCompareRowInput => row !== null);
  return rows.length > 0 ? rows : null;
}

function parseStoredSession(raw: string): QuickCompareSession | null {
  try {
    const data = JSON.parse(raw) as unknown;
    if (Array.isArray(data)) {
      const rows = parseRowsPayload(data);
      return rows ? { rows, groupName: "", addVatOnPromote: false } : null;
    }
    if (data && typeof data === "object") {
      const record = data as {
        rows?: unknown;
        groupName?: unknown;
        addVatOnPromote?: unknown;
        rowTotalsIncludeVat?: unknown;
      };
      const rows = parseRowsPayload(record.rows);
      if (!rows) return null;
      const groupName = typeof record.groupName === "string" ? record.groupName : "";
      const addVatOnPromote = record.addVatOnPromote === true;
      const rowTotalsIncludeVat = record.rowTotalsIncludeVat === true;
      return { rows, groupName, addVatOnPromote, rowTotalsIncludeVat };
    }
  } catch {
    return null;
  }
  return null;
}

export function loadStoredQuickCompareSession(): QuickCompareSession | null {
  const current = sessionStorage.getItem(STORAGE_KEY);
  if (current) {
    const parsed = parseStoredSession(current);
    if (parsed) return parsed;
  }
  const legacy = sessionStorage.getItem(STORAGE_KEY_LEGACY);
  if (!legacy) return null;
  const parsed = parseStoredSession(legacy);
  if (!parsed) return null;
  sessionStorage.removeItem(STORAGE_KEY_LEGACY);
  return parsed;
}

export function saveQuickCompareSession(session: QuickCompareSession) {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearQuickCompareSessionStorage(): void {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.removeItem(STORAGE_KEY);
  sessionStorage.removeItem(STORAGE_KEY_LEGACY);
  sessionStorage.removeItem(OPEN_KEY);
}

export function resetQuickCompareVatToggleInSession() {
  const parsed = loadStoredQuickCompareSession();
  if (!parsed) return;
  saveQuickCompareSession({ ...parsed, addVatOnPromote: false });
}

export function defaultQuickCompareRows(): QuickCompareRowInput[] {
  return defaultRows();
}

export function useQuickCompareOpenState() {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      setOpen(sessionStorage.getItem(OPEN_KEY) === "1");
      setReady(true);
    });
  }, []);

  const setOpenPersisted = useCallback((next: boolean) => {
    setOpen(next);
    sessionStorage.setItem(OPEN_KEY, next ? "1" : "0");
  }, []);

  return { open, setOpen: setOpenPersisted, ready };
}

export function QuickCompareOpenIcon({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <IconActionButton
      label="เทียบราคา"
      icon={UiIcons.quickCompare}
      iconClassName="text-olive"
      emphasis={open}
      className="home-bento-action-btn"
      aria-expanded={open}
      aria-controls="home-quick-compare"
      onClick={() => onOpenChange(!open)}
    />
  );
}