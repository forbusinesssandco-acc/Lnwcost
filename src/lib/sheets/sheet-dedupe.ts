import { isProjectCostTab } from "@/constants/projects";
import { ISSUED_DOC_KINDS, REQUIRED_TABS, TAB_NAMES } from "@/constants/sheets";
import { issuedDocLineTabTitle, issuedDocTabTitle } from "@/lib/sheets/issued-doc-tabs";
import type { TabGrid } from "@/lib/sheets/mutate";

function rowObject(headers: string[], row: string[]): Record<string, string> {
  return Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]));
}

type PartySpec = { kind: "party"; id: string; tax: string; name: string };
type IdSpec = { kind: "id"; id: string };
type CompositeSpec = { kind: "composite"; fields: string[] };
type ProjectSpec = { kind: "project" };
type TabDedupeSpec = PartySpec | IdSpec | CompositeSpec | ProjectSpec;

const PARTY_SPECS: Record<string, PartySpec> = {
  [TAB_NAMES.companies]: { kind: "party", id: "company_id", tax: "tax_id", name: "company_name" },
  [TAB_NAMES.suppliers]: { kind: "party", id: "supplier_id", tax: "tax_id", name: "supplier_name" },
  [TAB_NAMES.customers]: { kind: "party", id: "customer_id", tax: "tax_id", name: "customer_name" },
};

const ID_TABS: Record<string, string> = {
  [TAB_NAMES.quotes]: "doc_id",
  [TAB_NAMES.history]: "history_id",
  [TAB_NAMES.purchases]: "purchase_id",
};

function staticTabSpecs(): Record<string, TabDedupeSpec> {
  const out: Record<string, TabDedupeSpec> = {
    [TAB_NAMES.lines]: { kind: "composite", fields: ["doc_id", "item_row_id"] },
    [TAB_NAMES.purchaseLines]: { kind: "composite", fields: ["purchase_id", "line_id"] },
    [TAB_NAMES.banks]: { kind: "composite", fields: ["doc_id", "account_row_id"] },
  };
  for (const kind of ISSUED_DOC_KINDS) {
    const doc = issuedDocTabTitle(kind);
    const line = issuedDocLineTabTitle(kind);
    if (doc) out[doc] = { kind: "id", id: "doc_id" };
    if (line) out[line] = { kind: "composite", fields: ["doc_id", "item_row_id"] };
  }
  return out;
}

function specForTab(title: string): TabDedupeSpec | null {
  if (title in PARTY_SPECS) return PARTY_SPECS[title]!;
  if (title in ID_TABS) return { kind: "id", id: ID_TABS[title]! };
  const staticSpecs = staticTabSpecs();
  if (title in staticSpecs) return staticSpecs[title]!;
  if (isProjectCostTab(title)) return { kind: "project" };
  return null;
}

function normTax(value: string): string {
  return value.replace(/\D/g, "");
}

function rowScore(obj: Record<string, string>, preferIds: Set<string>, idField: string): number {
  const id = (obj[idField] ?? "").trim();
  if (preferIds.has(id)) return 2;
  return id ? 1 : 0;
}

function dedupeRows(
  grid: TabGrid,
  keyFor: (obj: Record<string, string>) => string,
  scoreFor: (obj: Record<string, string>) => number,
): number {
  if (grid.rows.length < 2) return 0;
  const before = grid.rows.length;
  const objects = grid.rows.map((row) => rowObject(grid.headers, row));
  const order = objects.map((obj, index) => ({ obj, index })).sort((a, b) => scoreFor(b.obj) - scoreFor(a.obj));
  const used = new Set<string>();
  const keep: number[] = [];
  for (const { obj, index } of order) {
    const key = keyFor(obj);
    if (!key) {
      keep.push(index);
      continue;
    }
    if (used.has(key)) continue;
    used.add(key);
    keep.push(index);
  }
  keep.sort((a, b) => a - b);
  grid.rows = keep.map((index) => grid.rows[index]!);
  return before - grid.rows.length;
}

export function dedupeTabGrid(grid: TabGrid, title: string, preferIds?: Set<string>): number {
  const spec = specForTab(title);
  if (!spec || grid.headers.length === 0) return 0;
  const ids = preferIds ?? new Set<string>();

  if (spec.kind === "party") {
    const idField = spec.id;
    return dedupeRows(
      grid,
      (obj) => {
        const tax = normTax(obj[spec.tax] ?? "");
        if (tax.length === 13) return `tax:${tax}`;
        const name = (obj[spec.name] ?? "").trim().toLowerCase();
        if (name) return `name:${name}`;
        const id = (obj[idField] ?? "").trim();
        return id ? `id:${id}` : "";
      },
      (obj) => rowScore(obj, ids, idField),
    );
  }

  if (spec.kind === "id") {
    return dedupeRows(
      grid,
      (obj) => {
        const id = (obj[spec.id] ?? "").trim();
        return id ? `id:${id}` : "";
      },
      (obj) => rowScore(obj, ids, spec.id),
    );
  }

  if (spec.kind === "composite") {
    return dedupeRows(
      grid,
      (obj) => {
        const parts = spec.fields.map((field) => (obj[field] ?? "").trim()).filter(Boolean);
        return parts.length === spec.fields.length ? parts.join("\0") : "";
      },
      () => 0,
    );
  }

  // แท็บ Project — ซ้ำเมื่อรายการ+วันที่ซื้อ+ยอดจ่ายจริงตรงกัน
  const nameCol = grid.headers.indexOf("รายการ");
  const paidCol = grid.headers.indexOf("ยอดจ่ายจริง");
  const dateCol = grid.headers.indexOf("วันที่ซื้อ");
  if (nameCol < 0) return 0;
  return dedupeRows(
    grid,
    (obj) => {
      const name = (obj[grid.headers[nameCol]!] ?? "").trim().toLowerCase();
      if (!name) return "";
      const paid = paidCol >= 0 ? (obj[grid.headers[paidCol]!] ?? "").trim() : "";
      const date = dateCol >= 0 ? (obj[grid.headers[dateCol]!] ?? "").trim() : "";
      return `${name}|${date}|${paid}`;
    },
    () => 0,
  );
}

export function repairAllGrids(grids: Record<string, TabGrid>, extraTabs: string[] = []): Record<string, number> {
  const titles = new Set<string>([
    ...REQUIRED_TABS.map((tab) => tab.title),
    ...extraTabs,
  ]);
  const report: Record<string, number> = {};
  for (const title of titles) {
    const grid = grids[title];
    if (!grid) continue;
    const removed = dedupeTabGrid(grid, title);
    if (removed > 0) report[title] = removed;
  }
  return report;
}