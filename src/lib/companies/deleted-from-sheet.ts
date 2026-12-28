import type { CompanySheetRowPatch } from "@/lib/companies/sheet-row";
import { requireCompanyAccount } from "@/lib/companies/account-db";

function storageKey(accountId: string): string {
  return `lnwcost:deleted-company-ids:${accountId}`;
}

function taxDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function readKeys(accountId = requireCompanyAccount()): Set<string> {
  if (typeof localStorage === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(storageKey(accountId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((entry): entry is string => typeof entry === "string" && entry.length > 0));
  } catch {
    return new Set();
  }
}

function writeKeys(keys: Set<string>, accountId: string): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(storageKey(accountId), JSON.stringify([...keys]));
}

export function rememberDeletedCompany(record: Pick<CompanySheetRowPatch, "id" | "taxId">, accountId = requireCompanyAccount()): void {
  const keys = readKeys(accountId);
  const id = record.id.trim();
  if (id) keys.add(id);
  const tax = taxDigits(record.taxId);
  if (tax.length === 13) keys.add(`tax:${tax}`);
  writeKeys(keys, accountId);
}

export function forgetDeletedCompany(record: Pick<CompanySheetRowPatch, "id" | "taxId">, accountId = requireCompanyAccount()): void {
  const keys = readKeys(accountId);
  const id = record.id.trim();
  if (id) keys.delete(id);
  const tax = taxDigits(record.taxId);
  if (tax.length === 13) keys.delete(`tax:${tax}`);
  writeKeys(keys, accountId);
}

export function sheetCompanyDeletionBlocked(patch: CompanySheetRowPatch, keys = readKeys()): boolean {
  const id = patch.id.trim();
  if (id && keys.has(id)) return true;
  const tax = taxDigits(patch.taxId);
  return tax.length === 13 && keys.has(`tax:${tax}`);
}
