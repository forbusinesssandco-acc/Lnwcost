import { HQ_BRANCH, HQ_BRANCH_CODE, padBranchCode } from "@/lib/party-branch";
import type { PoCatalogSupplier } from "@/lib/sheets/google";

/** ตัวเลือกสาขาใน SheetSuggest — `name` เป็นข้อความแสดงหลัก */
export type PartyBranchOption = {
  name: string;
  branch: string;
  branchCode: string;
  branchName: string;
};

function partyNameMatches(partyName: string, rowName: string): boolean {
  const key = partyName.trim();
  const candidate = rowName.trim();
  if (!key || !candidate) return false;
  if (candidate === key) return true;
  return candidate.localeCompare(key, "th", { sensitivity: "accent" }) === 0;
}

function branchVariantKey(branch: string, branchCode: string): string {
  return `${branch.trim().toLowerCase()}|${padBranchCode(branchCode)}`;
}

export function partyBranchOptionLabel(fields: {
  branch?: string;
  branchCode?: string;
  branchName?: string;
}): string {
  const branch = (fields.branch ?? "").trim();
  const code = padBranchCode(fields.branchCode);
  const name = (fields.branchName ?? "").trim();
  if (branch) return branch;
  if (code === HQ_BRANCH_CODE) return HQ_BRANCH;
  if (code) return `สาขาที่ ${code}`;
  return name;
}

export function partyBranchCodeOptionLabel(fields: { branch?: string; branchCode?: string }): string {
  const padded = padBranchCode(fields.branchCode);
  if (padded) return padded;
  return (fields.branch ?? "").trim() === HQ_BRANCH ? HQ_BRANCH_CODE : "";
}

export function toPartyBranchOption(row: PoCatalogSupplier): PartyBranchOption {
  const branch = (row.branch ?? "").trim();
  const branchCode = (row.branchCode ?? "").trim();
  const branchName = (row.branchName ?? "").trim();
  const fields = { branch, branchCode, branchName };
  return {
    branch,
    branchCode,
    branchName,
    name: partyBranchOptionLabel(fields),
  };
}

/** แถวชีตคู่ค้าที่ชื่อตรงกัน — หลายสาขาคนละ supplier_id */
export function partyBranchOptions(
  partyName: string,
  tabRows: readonly PoCatalogSupplier[],
): PartyBranchOption[] {
  const key = partyName.trim();
  if (!key) return [];
  const out: PartyBranchOption[] = [];
  const seen = new Set<string>();
  for (const row of tabRows) {
    if (!partyNameMatches(key, row.name)) continue;
    const branch = (row.branch ?? "").trim();
    const branchCode = (row.branchCode ?? "").trim();
    const branchName = (row.branchName ?? "").trim();
    if (!branch && !branchCode && !branchName) continue;
    const variant = branchVariantKey(branch, branchCode);
    if (seen.has(variant)) continue;
    seen.add(variant);
    out.push(toPartyBranchOption(row));
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "th"));
}

function pickLonger(a: string, b: string): string {
  const left = a.trim();
  const right = b.trim();
  if (!left) return right;
  if (!right) return left;
  return left.length >= right.length ? left : right;
}

/** คู่ค้าคนเดียวกัน — รวมฟิลด์จากแท็บ customers + suppliers */
export function mergeCatalogParty(a: PoCatalogSupplier, b: PoCatalogSupplier): PoCatalogSupplier {
  return {
    id: a.id.trim() || b.id.trim(),
    name: a.name.trim() || b.name.trim(),
    address: pickLonger(a.address, b.address),
    taxId: a.taxId.trim() || b.taxId.trim(),
    phone: a.phone.trim() || b.phone.trim(),
    email: a.email.trim() || b.email.trim(),
    contact: a.contact.trim() || b.contact.trim(),
    branch: (a.branch ?? "").trim() || (b.branch ?? "").trim(),
    branchCode: (a.branchCode ?? "").trim() || (b.branchCode ?? "").trim(),
    branchName: (a.branchName ?? "").trim() || (b.branchName ?? "").trim(),
  };
}

export function unifiedSheetParties(
  customers: readonly PoCatalogSupplier[],
  suppliers: readonly PoCatalogSupplier[],
): PoCatalogSupplier[] {
  const merged = new Map<string, PoCatalogSupplier>();
  for (const row of [...customers, ...suppliers]) {
    const key = row.name.trim();
    if (!key) continue;
    const prev = merged.get(key);
    merged.set(key, prev ? mergeCatalogParty(prev, row) : row);
  }
  return [...merged.values()].sort((a, b) => a.name.localeCompare(b.name, "th"));
}

/** จับคู่ชื่อองค์กรกับแถวในแคตตาล็อกชีต (คู่ค้าในชีต) */
export function catalogPartyByName<T extends { name: string }>(name: string, options: readonly T[]): T | null {
  const key = name.trim();
  if (!key) return null;
  const exact = options.find((row) => row.name.trim() === key);
  if (exact) return exact;
  return options.find((row) => row.name.localeCompare(key, "th", { sensitivity: "accent" }) === 0) ?? null;
}