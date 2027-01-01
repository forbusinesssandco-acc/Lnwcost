"use client";

import { useCallback, useEffect, useState } from "react";
import { UiIcons } from "@/components/icons";
import { IconActionButton } from "@/components/ui-surface";
import type { QuickCompareRowInput } from "@/lib/quick-compare";

const STORAGE_KEY = "lnwcost:quick-compare:v2";
export const QUICK_COMPARE_OPEN_KEY = "lnwcost:quick-compare:open";

function scopedKey(base: string, accountId: string): string {
  return `${base}:${accountId.trim() || "__local__"}`;
}

export function quickCompareOpenStorageKey(accountId: string): string {
  return scopedKey(QUICK_COMPARE_OPEN_KEY, accountId);
}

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

export function loadStoredQuickCompareSession(accountId: string): QuickCompareSession | null {
  const current = sessionStorage.getItem(scopedKey(STORAGE_KEY, accountId));
  if (current) {
    const parsed = parseStoredSession(current);
    if (parsed) return parsed;
  }
  return null;
}

export function saveQuickCompareSession(accountId: string, session: QuickCompareSession) {
  sessionStorage.setItem(scopedKey(STORAGE_KEY, accountId), JSON.stringify(session));
}

export function clearQuickCompareSessionStorage(): void {
  if (typeof sessionStorage === "undefined") return;
  const drop: string[] = [];
  for (let i = 0; i < sessionStorage.length; i += 1) {
    const key = sessionStorage.key(i);
    if (key?.startsWith("lnwcost:quick-compare:")) drop.push(key);
  }
  for (const key of drop) sessionStorage.removeItem(key);
}

export function resetQuickCompareVatToggleInSession(accountId: string) {
  const parsed = loadStoredQuickCompareSession(accountId);
  if (!parsed) return;
  saveQuickCompareSession(accountId, { ...parsed, addVatOnPromote: false });
}

export function defaultQuickCompareRows(): QuickCompareRowInput[] {
  return defaultRows();
}

export function useQuickCompareOpenState(accountId: string) {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const openKey = scopedKey(QUICK_COMPARE_OPEN_KEY, accountId);

  useEffect(() => {
    queueMicrotask(() => {
      setOpen(sessionStorage.getItem(openKey) === "1");
      setReady(true);
    });
  }, [openKey]);

  const setOpenPersisted = useCallback((next: boolean) => {
    setOpen(next);
    sessionStorage.setItem(openKey, next ? "1" : "0");
  }, [openKey]);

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