import { SUPPLIER_LABEL } from "@/constants/supplier-display";
import type { TabGrid } from "@/lib/sheets/mutate";
import { findPartyRowByIdentity, partyRowMatchKey } from "@/lib/sheets/party-sheet-match";

const SUPPLIER_CATALOG_FIELDS = [
  { key: "branch", label: "สาขา" },
  { key: "branch_code", label: "รหัสสาขา" },
  { key: "phone", label: "โทรศัพท์" },
  { key: "email", label: "อีเมล" },
  { key: "tax_id", label: "เลขผู้เสียภาษี" },
] as const;

function gridRows(grid: TabGrid | undefined): Record<string, string>[] {
  const headers = grid?.headers ?? [];
  return (grid?.rows ?? []).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""])));
}

export function describePartyRowFills(
  before: Record<string, string> | undefined,
  after: Record<string, string> | undefined,
  fields: readonly { key: string; label: string }[] = SUPPLIER_CATALOG_FIELDS,
): string[] {
  if (!before || !after) return [];
  const lines: string[] = [];
  for (const { key, label } of fields) {
    const prev = (before[key] ?? "").trim();
    const next = (after[key] ?? "").trim();
    if (prev === next) continue;
    if (!prev && next) lines.push(`${label} — → ${next}`);
    else lines.push(`${label} ${prev || "—"} → ${next || "—"}`);
  }
  return lines;
}

export function summarizeSupplierCatalogSync(
  beforeGrid: TabGrid | undefined,
  afterGrid: TabGrid | undefined,
  supplierRows: Record<string, string>[],
): string[] {
  const before = gridRows(beforeGrid);
  const after = gridRows(afterGrid);
  const lines: string[] = [];
  const seen = new Set<string>();
  for (const seed of supplierRows) {
    const matchKey = partyRowMatchKey(seed, "supplier_name", "tax_id");
    if (!matchKey || seen.has(matchKey)) continue;
    seen.add(matchKey);
    const beforePeer = findPartyRowByIdentity(before, seed, "supplier_name", "tax_id");
    const afterPeer = findPartyRowByIdentity(after, seed, "supplier_name", "tax_id");
    const beforeCount = before.filter((row) => partyRowMatchKey(row, "supplier_name", "tax_id") === matchKey).length;
    const afterCount = after.filter((row) => partyRowMatchKey(row, "supplier_name", "tax_id") === matchKey).length;
    if (beforeCount > afterCount) {
      lines.push(`รวมแถวซ้ำในแท็บ ${SUPPLIER_LABEL} (${beforeCount} → ${afterCount})`);
    }
    lines.push(...describePartyRowFills(beforePeer, afterPeer));
  }
  return lines;
}