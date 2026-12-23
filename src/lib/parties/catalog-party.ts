import type { PoCatalogSupplier } from "@/lib/sheets/google";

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