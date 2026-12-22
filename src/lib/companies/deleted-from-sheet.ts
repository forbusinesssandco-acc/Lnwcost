import type { CompanySheetRowPatch } from "@/lib/companies/sheet-row";

const STORAGE_KEY = "lnwcost:deleted-company-ids";

function taxDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function readKeys(): Set<string> {
  if (typeof localStorage === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((entry): entry is string => typeof entry === "string" && entry.length > 0));
  } catch {
    return new Set();
  }
}

function writeKeys(keys: Set<string>): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...keys]));
}

export function rememberDeletedCompany(record: Pick<CompanySheetRowPatch, "id" | "taxId">): void {
  const keys = readKeys();
  const id = record.id.trim();
  if (id) keys.add(id);
  const tax = taxDigits(record.taxId);
  if (tax.length === 13) keys.add(`tax:${tax}`);
  writeKeys(keys);
}

export function forgetDeletedCompany(record: Pick<CompanySheetRowPatch, "id" | "taxId">): void {
  const keys = readKeys();
  const id = record.id.trim();
  if (id) keys.delete(id);
  const tax = taxDigits(record.taxId);
  if (tax.length === 13) keys.delete(`tax:${tax}`);
  writeKeys(keys);
}

export function sheetCompanyDeletionBlocked(patch: CompanySheetRowPatch, keys = readKeys()): boolean {
  const id = patch.id.trim();
  if (id && keys.has(id)) return true;
  const tax = taxDigits(patch.taxId);
  return tax.length === 13 && keys.has(`tax:${tax}`);
}