import { schemaHeadersForTab } from "@/constants/sheets";
import { headerRowsForSchema, sheetDataRowOffset, tabGridIsBlank } from "@/lib/sheets/sheet-header-rows";

export function plannedHeaderOrder(currentHeaders: readonly string[], canonicalHeaders: readonly string[]): string[] {
  const canonicalSet = new Set(canonicalHeaders);
  const trimmed = currentHeaders.map((cell) => cell.trim());
  const present = new Set(trimmed.filter(Boolean));
  const orderedKnown = canonicalHeaders.filter((header) => present.has(header));
  const missingKnown = canonicalHeaders.filter((header) => !present.has(header));
  const extras: string[] = [];
  for (const header of trimmed) {
    if (!header || canonicalSet.has(header) || extras.includes(header)) continue;
    extras.push(header);
  }
  return [...orderedKnown, ...missingKnown, ...extras];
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
  const offset = sheetDataRowOffset(grid);
  const targetHeader = plannedHeaderOrder(grid[0] ?? [], canonicalHeaders);
  if (headerRowMatches(grid[0] ?? [], targetHeader)) return { grid, changed: false };

  const indexByHeader = new Map<string, number>();
  (grid[0] ?? []).forEach((raw, index) => {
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
    next.push(remap(grid[index] ?? []));
  }
  for (let index = offset; index < grid.length; index += 1) {
    next.push(remap(grid[index] ?? []));
  }
  return { grid: next, changed: true };
}

export function canonicalHeadersForTabTitle(title: string): readonly string[] | undefined {
  return schemaHeadersForTab(title);
}