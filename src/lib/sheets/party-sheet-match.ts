import { ADDRESS_HEADERS } from "@/constants/sheets";
import { HQ_BRANCH, storedBranchCode } from "@/lib/party-branch";
import { partyIdFromNameAndBranch } from "@/lib/sheets/ids";

function normTax(value: string): string {
  return value.replace(/\D/g, "");
}

export function partyAddressFingerprint(row: Record<string, string>): string {
  return ADDRESS_HEADERS.map((key) => (row[key] ?? "").trim().toLowerCase()).join("\u0001");
}

/** คีย์จับคู่แถว: เลขภาษี+ที่อยู่ หรือชื่อ+ที่อยู่เมื่อไม่มีเลขภาษีครบ */
export function partyRowMatchKey(
  row: Record<string, string>,
  nameKey: string,
  taxKey: string,
): string {
  const address = partyAddressFingerprint(row);
  if (!address.replace(/\u0001/g, "").trim()) return "";
  const tax = normTax(row[taxKey] ?? "");
  if (tax.length === 13) return `tax:${tax}\u0001${address}`;
  const name = (row[nameKey] ?? "").trim().toLowerCase();
  if (name) return `name:${name}\u0001${address}`;
  return "";
}

export function partyRowsMatch(
  a: Record<string, string>,
  b: Record<string, string>,
  nameKey: string,
  taxKey: string,
): boolean {
  const key = partyRowMatchKey(a, nameKey, taxKey);
  return Boolean(key && key === partyRowMatchKey(b, nameKey, taxKey));
}

export function mergeBranchFields(
  previous: Record<string, string>,
  incoming: Record<string, string>,
): Pick<Record<string, string>, "branch" | "branch_code"> {
  const prevBranch = (previous.branch ?? "").trim();
  const prevCode = (previous.branch_code ?? "").trim();
  const nextBranch = (incoming.branch ?? "").trim();
  const nextCode = (incoming.branch_code ?? "").trim();
  const branch = prevBranch || nextBranch;
  const branch_code = storedBranchCode(branch, prevCode || nextCode);
  return { branch, branch_code };
}

export function fillBlankPartyFields(
  incoming: Record<string, string>,
  previous: Record<string, string> | undefined,
  fields: readonly string[],
): Record<string, string> {
  const merged = { ...incoming };
  if (!previous) return merged;
  const keepAddress = !ADDRESS_HEADERS.some((key) => merged[key]?.trim());
  for (const field of fields) {
    if (!keepAddress && (ADDRESS_HEADERS as readonly string[]).includes(field)) continue;
    if (!merged[field]?.trim() && previous[field]?.trim()) merged[field] = previous[field] ?? "";
  }
  if (!merged.created_at?.trim() && previous.created_at?.trim()) merged.created_at = previous.created_at;
  const branchMerged = mergeBranchFields(previous, merged);
  merged.branch = branchMerged.branch;
  merged.branch_code = branchMerged.branch_code;
  return merged;
}

export function findPartyRowByIdentity(
  rows: Record<string, string>[],
  incoming: Record<string, string>,
  nameKey: string,
  taxKey: string,
): Record<string, string> | undefined {
  return rows.find((row) => partyRowsMatch(row, incoming, nameKey, taxKey));
}

export function recalcSupplierOrCustomerId(row: Record<string, string>, nameKey: string): string {
  return partyIdFromNameAndBranch(row[nameKey] ?? "", row.branch ?? "", row.branch_code ?? "");
}

export type PartyRowSpec = {
  idKey: string;
  nameKey: string;
  taxKey: string;
  mergeFields: readonly string[];
  /** companies ใช้ UUID เดิม ไม่คำนวณ hash ใหม่ */
  recalcId: boolean;
};

export function resolvePartyRowAgainstSheet(
  existingRows: Record<string, string>[],
  incoming: Record<string, string>,
  spec: PartyRowSpec,
): { merged: Record<string, string>; idMap: Map<string, string> } {
  const idMap = new Map<string, string>();
  const byIdentity = findPartyRowByIdentity(existingRows, incoming, spec.nameKey, spec.taxKey);
  const byId = existingRows.find((row) => (row[spec.idKey] ?? "").trim() === (incoming[spec.idKey] ?? "").trim());
  const previous = byIdentity ?? byId;
  let merged = fillBlankPartyFields(incoming, previous, spec.mergeFields);

  const matchKey = partyRowMatchKey(merged, spec.nameKey, spec.taxKey);
  const peers = matchKey
    ? existingRows.filter((row) => partyRowMatchKey(row, spec.nameKey, spec.taxKey) === matchKey)
    : previous
      ? [previous]
      : [];

  if (spec.recalcId) {
    const nextId = recalcSupplierOrCustomerId(merged, spec.nameKey);
    for (const peer of peers) {
      const oldId = (peer[spec.idKey] ?? "").trim();
      if (oldId && oldId !== nextId) idMap.set(oldId, nextId);
    }
    const incomingId = (incoming[spec.idKey] ?? "").trim();
    if (incomingId && incomingId !== nextId) idMap.set(incomingId, nextId);
    merged = { ...merged, [spec.idKey]: nextId };
  } else if (previous) {
    const incomingId = (incoming[spec.idKey] ?? "").trim();
    const previousId = (previous[spec.idKey] ?? "").trim();
    const keepId = incomingId || previousId;
    if (keepId) merged = { ...merged, [spec.idKey]: keepId };
  }

  return { merged, idMap };
}

/** รวมแถวซ้ำที่เหลือในแท็บ (เลขภาษี/ชื่อ+ที่อยู่เดียวกัน) */
export function collapsePartyDuplicateRows(grid: { headers: string[]; rows: string[][] }, spec: PartyRowSpec): Map<string, string> {
  const idMap = new Map<string, string>();
  const objects = grid.rows.map((row, index) => ({ row, index, obj: Object.fromEntries(grid.headers.map((h, i) => [h, row[i] ?? ""])) }));
  const groups = new Map<string, typeof objects>();
  for (const entry of objects) {
    const key = partyRowMatchKey(entry.obj, spec.nameKey, spec.taxKey);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(entry);
    groups.set(key, list);
  }
  const drop = new Set<number>();
  for (const [, group] of groups) {
    if (group.length < 2) continue;
    group.sort((a, b) => a.index - b.index);
    let base = { ...group[0]!.obj };
    for (let i = 1; i < group.length; i += 1) {
      const peer = group[i]!;
      base = fillBlankPartyFields(base, peer.obj, spec.mergeFields);
      drop.add(peer.index);
    }
    if (spec.recalcId) {
      const nextId = recalcSupplierOrCustomerId(base, spec.nameKey);
      for (const entry of group) {
        const oldId = (entry.obj[spec.idKey] ?? "").trim();
        if (oldId && oldId !== nextId) idMap.set(oldId, nextId);
      }
      base[spec.idKey] = nextId;
    }
    const cells = grid.headers.map((header) => base[header] ?? "");
    grid.rows[group[0]!.index] = cells;
  }
  if (drop.size > 0) {
    grid.rows = grid.rows.filter((_, index) => !drop.has(index));
  }
  return idMap;
}

export function emptyBranchRow(row: Record<string, string>): boolean {
  return !(row.branch ?? "").trim() && !(row.branch_code ?? "").trim();
}

export function isHqBranchRow(row: Record<string, string>): boolean {
  const branch = (row.branch ?? "").trim();
  return branch === HQ_BRANCH || storedBranchCode(branch, row.branch_code ?? "") === "00000";
}

function rowObject(headers: string[], row: string[]): Record<string, string> {
  return Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]));
}

export function applyPartyTabRecords(
  grid: { headers: string[]; rows: string[][] },
  records: Record<string, string>[],
  spec: PartyRowSpec,
  upsertRow: (merged: Record<string, string>) => void,
): Map<string, string> {
  const idMap = new Map<string, string>();
  for (const record of records) {
    if (!(record[spec.nameKey] ?? "").trim()) continue;
    const existingRows = grid.rows.map((row) => rowObject(grid.headers, row));
    const { merged, idMap: delta } = resolvePartyRowAgainstSheet(existingRows, record, spec);
    for (const [k, v] of delta) idMap.set(k, v);
    upsertRow(merged);
  }
  const collapseMap = collapsePartyDuplicateRows(grid, spec);
  for (const [k, v] of collapseMap) idMap.set(k, v);
  return idMap;
}