import { normalizeFlexibleDate } from "@/lib/dates";

export type ProductListRow = {
  productKey: string;
  itemName: string;
  spec: string;
  standardUnit: string;
  effectiveUnitPrice: string;
  supplierName: string;
  recordedAt: string;
};

type SheetRow = Record<string, string>;

function lineLookupKey(docId: string, itemRowId: string): string {
  return `${docId.trim()}\n${itemRowId.trim()}`;
}

export function productGroupKey(matchKey: string, itemName: string, spec: string): string {
  const mk = matchKey.trim();
  if (mk) return `mk:${mk}`;
  const name = itemName.trim().toLocaleLowerCase("th");
  const sp = spec.trim().toLocaleLowerCase("th");
  return `nm:${name}\n${sp}`;
}

function recordedAtSortKey(value: string): number {
  const raw = value.trim();
  if (!raw) return 0;
  const dateOnly = raw.length >= 10 ? raw.slice(0, 10) : raw;
  const iso = normalizeFlexibleDate(dateOnly) || normalizeFlexibleDate(raw);
  if (iso) {
    const t = Date.parse(`${iso}T12:00:00Z`);
    if (Number.isFinite(t)) return t;
  }
  const direct = Date.parse(raw);
  return Number.isFinite(direct) ? direct : 0;
}

/** หนึ่งรายการต่อสินค้า — เลือกแถว price_history ที่ recorded_at ล่าสุด */
export function buildProductList(history: SheetRow[], lines: SheetRow[]): ProductListRow[] {
  const specByLine = new Map<string, string>();
  for (const row of lines) {
    const key = lineLookupKey(row.doc_id ?? "", row.item_row_id ?? "");
    if (!key.trim() || key === "\n") continue;
    specByLine.set(key, (row.spec ?? "").trim());
  }

  const best = new Map<string, { row: SheetRow; spec: string; sort: number }>();
  for (const row of history) {
    const name = (row.item_name ?? "").trim();
    if (!name) continue;
    const lineKey = lineLookupKey(row.doc_id ?? "", row.item_row_id ?? "");
    const spec = specByLine.get(lineKey) ?? "";
    const gk = productGroupKey(row.match_key ?? "", name, spec);
    const sort = recordedAtSortKey(row.recorded_at ?? "");
    const prev = best.get(gk);
    if (!prev || sort > prev.sort) {
      best.set(gk, { row, spec, sort });
    }
  }

  const out: ProductListRow[] = [];
  for (const [productKey, { row, spec }] of best) {
    out.push({
      productKey,
      itemName: (row.item_name ?? "").trim(),
      spec,
      standardUnit: (row.standard_unit ?? "").trim(),
      effectiveUnitPrice: (row.effective_unit_price ?? "").trim(),
      supplierName: (row.supplier_name ?? "").trim(),
      recordedAt: (row.recorded_at ?? "").trim(),
    });
  }
  out.sort((a, b) => a.itemName.localeCompare(b.itemName, "th"));
  return out;
}

export function filterProductList(items: ProductListRow[], query: string): ProductListRow[] {
  const needle = query.trim().toLocaleLowerCase("th");
  if (!needle) return items;
  return items.filter((item) => {
    const hay = [item.itemName, item.spec, item.supplierName].join("\n").toLocaleLowerCase("th");
    return hay.includes(needle);
  });
}