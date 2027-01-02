import {
  HQ_BRANCH,
  HQ_BRANCH_CODE,
  branchInputDisplay,
  padBranchCode,
  type ListedPartyOffice,
} from "@/lib/party-branch";
import type { PoCatalogSupplier } from "@/lib/sheets/google";

export { splitCatalogPartyNameAndBranch } from "@/lib/parties/party-catalog-name";

/** ตัวเลือกสาขาใน SheetSuggest — `name` เป็นข้อความแสดงหลัก */
export type PartyBranchOption = {
  name: string;
  branch: string;
  branchCode: string;
  /** จากเอกสารจับหรือแถวชีต — ใช้เติมที่อยู่เมื่อเลือกสาขา */
  address?: string;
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

export function partyBranchOptionLabel(fields: { branch?: string; branchCode?: string }): string {
  const branch = (fields.branch ?? "").trim();
  const code = padBranchCode(fields.branchCode);
  if (branch) return branch;
  if (code === HQ_BRANCH_CODE) return HQ_BRANCH;
  if (code) return `สาขาที่ ${code}`;
  return "";
}

/** ป้ายใน SheetSuggest ช่องสาขา — ไม่ซ้ำคำว่า สาขา */
export function partyBranchSuggestLabel(fields: { branch?: string; branchCode?: string }): string {
  const branch = branchInputDisplay((fields.branch ?? "").trim());
  const code = padBranchCode(fields.branchCode);
  if (branch) return branch;
  if (code === HQ_BRANCH_CODE) return HQ_BRANCH;
  if (code) return `ที่ ${code}`;
  return "";
}

export function partyBranchCodeOptionLabel(fields: { branch?: string; branchCode?: string }): string {
  const padded = padBranchCode(fields.branchCode);
  if (padded) return padded;
  return (fields.branch ?? "").trim() === HQ_BRANCH ? HQ_BRANCH_CODE : "";
}

export function toPartyBranchOption(row: PoCatalogSupplier): PartyBranchOption {
  const branch = (row.branch ?? "").trim();
  const branchCode = (row.branchCode ?? "").trim();
  const fields = { branch, branchCode };
  return {
    branch,
    branchCode,
    name: partyBranchSuggestLabel(fields),
    address: row.address?.trim() || undefined,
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
    if (!branch && !branchCode) continue;
    const variant = branchVariantKey(branch, branchCode);
    if (seen.has(variant)) continue;
    seen.add(variant);
    out.push(toPartyBranchOption(row));
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "th"));
}

/** สาขาจากหัวใบที่ยังไม่ขึ้นชีต — แสดงใน SheetSuggest ก่อนซิงก์ */
export function partyBranchOptionsFromListedOffices(
  partyName: string,
  documentSellerName: string,
  offices: readonly ListedPartyOffice[],
): PartyBranchOption[] {
  const key = partyName.trim();
  const docSeller = documentSellerName.trim();
  if (!key || !docSeller || !partyNameMatches(key, docSeller) || offices.length === 0) return [];
  return offices.map((office) => ({
    branch: office.branch.trim(),
    branchCode: office.branchCode.trim(),
    name: partyBranchSuggestLabel(office),
    address: office.address.trim() || undefined,
  }));
}

export function catalogPartyByBranchVariant(
  partyName: string,
  branch: string,
  branchCode: string,
  tabRows: readonly PoCatalogSupplier[],
): PoCatalogSupplier | null {
  const key = branchVariantKey(branch, branchCode);
  for (const row of tabRows) {
    if (!partyNameMatches(partyName, row.name)) continue;
    if (branchVariantKey(row.branch ?? "", row.branchCode ?? "") === key) return row;
  }
  return null;
}

export function mergePartyBranchOptions(...groups: readonly PartyBranchOption[][]): PartyBranchOption[] {
  const out: PartyBranchOption[] = [];
  const seen = new Set<string>();
  for (const group of groups) {
    for (const option of group) {
      const key = branchVariantKey(option.branch, option.branchCode);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(option);
    }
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
