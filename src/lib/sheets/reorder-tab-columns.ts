import { schemaHeadersForTab } from "@/constants/sheets";
import { foldBranchNameIntoBranch } from "@/lib/party-branch";
import { headerRowsForSchema, sheetDataRowOffset, tabGridIsBlank } from "@/lib/sheets/sheet-header-rows";

/** คอลัมน์ชื่อสาขาเก่า — รวมเข้า branch แล้วไม่เก็บเป็น extra */
export const OBSOLETE_BRANCH_NAME_HEADERS = new Set([
  "branch_name",
  "seller_branch_name",
  "customer_branch_name",
  "issuer_branch_name",
  "counterparty_branch_name",
  "supplier_branch_name",
]);

const BRANCH_NAME_MERGE_INTO: Record<string, string> = {
  branch_name: "branch",
  seller_branch_name: "seller_branch",
  customer_branch_name: "customer_branch",
  issuer_branch_name: "issuer_branch",
  counterparty_branch_name: "counterparty_branch",
  supplier_branch_name: "supplier_branch",
};

export function mergeObsoleteBranchNameColumns(grid: string[][]): string[][] {
  if (grid.length === 0) return grid;
  const headers = (grid[0] ?? []).map((cell) => cell.trim());
  const pairs: { branchIdx: number; nameIdx: number }[] = [];
  for (const [nameHeader, branchHeader] of Object.entries(BRANCH_NAME_MERGE_INTO)) {
    const nameIdx = headers.indexOf(nameHeader);
    const branchIdx = headers.indexOf(branchHeader);
    if (nameIdx >= 0 && branchIdx >= 0) pairs.push({ branchIdx, nameIdx });
  }
  if (pairs.length === 0) return grid;
  const offset = sheetDataRowOffset(grid);
  const next = grid.map((row) => [...row]);
  for (let rowIndex = offset; rowIndex < next.length; rowIndex += 1) {
    const row = next[rowIndex]!;
    for (const { branchIdx, nameIdx } of pairs) {
      row[branchIdx] = foldBranchNameIntoBranch(row[branchIdx] ?? "", row[nameIdx] ?? "");
      row[nameIdx] = "";
    }
  }
  return next;
}

export function plannedHeaderOrder(currentHeaders: readonly string[], canonicalHeaders: readonly string[]): string[] {
  const canonicalSet = new Set(canonicalHeaders);
  const trimmed = currentHeaders.map((cell) => cell.trim());
  const extras: string[] = [];
  for (const header of trimmed) {
    if (!header || canonicalSet.has(header) || extras.includes(header)) continue;
    if (OBSOLETE_BRANCH_NAME_HEADERS.has(header)) continue;
    extras.push(header);
  }
  return [...canonicalHeaders, ...extras];
}

function headerRowMatches(current: readonly string[], target: readonly string[]): boolean {
  const left = current.map((cell) => cell.trim());
  while (left.length > 0 && !left[left.length - 1]) left.pop();
  return left.join("\0") === [...target].join("\0");
}

export function reorderTabGrid(
  grid: string[][],
  canonicalHeaders: readonly string[],
): { grid: string[][]; changed: boolean } {
  if (tabGridIsBlank(grid)) {
    return { grid: headerRowsForSchema(canonicalHeaders), changed: true };
  }
  const merged = mergeObsoleteBranchNameColumns(grid);
  const offset = sheetDataRowOffset(merged);
  const targetHeader = plannedHeaderOrder(merged[0] ?? [], canonicalHeaders);
  if (headerRowMatches(merged[0] ?? [], targetHeader)) {
    const changed = merged !== grid;
    return { grid: changed ? merged : grid, changed };
  }

  const indexByHeader = new Map<string, number>();
  (merged[0] ?? []).forEach((raw, index) => {
    const key = raw.trim();
    if (key && !indexByHeader.has(key)) indexByHeader.set(key, index);
  });
  const remap = (row: string[]) =>
    targetHeader.map((header) => {
      const index = indexByHeader.get(header);
      return index === undefined ? "" : (row[index] ?? "");
    });

  const next: string[][] = [targetHeader];
  for (let index = 1; index < offset; index += 1) {
    next.push(remap(merged[index] ?? []));
  }
  for (let index = offset; index < merged.length; index += 1) {
    next.push(remap(merged[index] ?? []));
  }
  return { grid: next, changed: true };
}

export function canonicalHeadersForTabTitle(title: string): readonly string[] | undefined {
  return schemaHeadersForTab(title);
}