import {
  MAPPABLE_BY_SECTION,
  pairHeaders,
  type ColumnPair,
} from "@/lib/import/column-map";

export const SUPPLIER_APPEND_FIELDS = MAPPABLE_BY_SECTION.suppliers;

export type DestFieldMap = { header: string; sourceIndex: number; field: string };

export function normalizePartyText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function normalizeTaxId(value: string): string {
  return value.replace(/\D/g, "");
}

export function destTabHasHeaders(headerRow: string[] | undefined): boolean {
  return Boolean(headerRow?.some((cell) => String(cell ?? "").trim()));
}

export function applyRememberedPairs(
  pairs: ColumnPair[],
  remembered: Record<string, string> | undefined,
): ColumnPair[] {
  if (!remembered) return pairs;
  const used = new Set(pairs.filter((pair) => pair.field && pair.confidence === "sure").map((pair) => pair.field!));
  return pairs.map((pair) => {
    if (pair.field && pair.confidence === "sure") return pair;
    const field = remembered[pair.sourceHeader] ?? remembered[normalizePartyText(pair.sourceHeader)];
    if (!field || used.has(field) || !SUPPLIER_APPEND_FIELDS.includes(field)) return pair;
    used.add(field);
    return { ...pair, field, section: "suppliers", confidence: "unsure" };
  });
}

export function destPairsNeedAsk(pairs: ColumnPair[]): boolean {
  const hasName = pairs.some((pair) => pair.field === "supplier_name");
  if (!hasName) return true;
  return pairs.some((pair) => pair.sourceHeader.trim() && !pair.field);
}

export function sourcePairsNeedAsk(pairs: ColumnPair[]): boolean {
  const hasName = pairs.some((pair) => pair.field === "supplier_name" || pair.field === "seller_name");
  if (!hasName) return true;
  return pairs.some((pair) => !pair.field && (pair.sourceHeader.trim() || pair.confidence === "unsure"));
}

export function supplierFieldFromPair(field: string | null): string | null {
  if (!field) return null;
  if (field === "seller_tax_id") return "tax_id";
  if (field === "seller_phone" || field === "seller_mobile") return "phone";
  if (field === "seller_email") return "email";
  if (field === "seller_website") return "website";
  if (field === "seller_address") return "address";
  if (field === "seller_branch") return "branch";
  if (field === "seller_branch_code") return "branch_code";
  return SUPPLIER_APPEND_FIELDS.includes(field) ? field : null;
}

export function cellsToSupplier(
  cells: string[],
  pairs: { sourceIndex: number; field: string | null }[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of pairs) {
    const field = supplierFieldFromPair(pair.field);
    if (!field) continue;
    const value = String(cells[pair.sourceIndex] ?? "").trim();
    if (!value) continue;
    if (field === "address_line1" || field === "address_line2") {
      out[field] = [out[field], value].filter(Boolean).join(" ");
    } else if (!out[field]) {
      out[field] = value;
    }
  }
  if (!out.supplier_name && out.seller_name) out.supplier_name = out.seller_name;
  return out;
}

export function destColumnMaps(headers: string[], pairs: ColumnPair[]): DestFieldMap[] {
  return pairs.flatMap((pair) => {
    const field = supplierFieldFromPair(pair.field);
    if (!field) return [];
    return [{ header: headers[pair.sourceIndex] ?? pair.sourceHeader, sourceIndex: pair.sourceIndex, field }];
  });
}

export function appendRowForDest(headers: string[], maps: DestFieldMap[], supplier: Record<string, string>): string[] {
  return headers.map((_, index) => {
    const map = maps.find((item) => item.sourceIndex === index);
    if (!map) return "";
    return supplier[map.field] ?? "";
  });
}

export function existingDestKeys(
  rows: string[][],
  maps: DestFieldMap[],
): { tax: Set<string>; name: Set<string> } {
  const tax = new Set<string>();
  const name = new Set<string>();
  const taxIndex = maps.find((item) => item.field === "tax_id")?.sourceIndex;
  const nameIndex = maps.find((item) => item.field === "supplier_name")?.sourceIndex;
  for (const row of rows) {
    if (taxIndex != null) {
      const value = normalizeTaxId(String(row[taxIndex] ?? ""));
      if (value) tax.add(value);
    }
    if (nameIndex != null) {
      const value = normalizePartyText(String(row[nameIndex] ?? ""));
      if (value) name.add(value);
    }
  }
  return { tax, name };
}

export function isDuplicateSupplier(
  supplier: Record<string, string>,
  keys: { tax: Set<string>; name: Set<string> },
): boolean {
  const tax = normalizeTaxId(supplier.tax_id ?? "");
  if (tax && keys.tax.has(tax)) return true;
  const name = normalizePartyText(supplier.supplier_name ?? "");
  return Boolean(name && keys.name.has(name));
}

export function planSupplierAppend(options: {
  destHeaders: string[];
  destRows: string[][];
  destPairs: ColumnPair[];
  incoming: Record<string, string>[];
}): { append: string[][]; written: Record<string, string>[]; skipped: number; error?: string } {
  if (!destTabHasHeaders(options.destHeaders)) {
    return { append: [], written: [], skipped: 0, error: "แท็บปลายทางยังไม่มีหัวคอลัมน์ — ใส่หัวคอลัมน์ก่อน หรือสร้างชีตใหม่" };
  }
  const maps = destColumnMaps(options.destHeaders, options.destPairs);
  if (!maps.some((item) => item.field === "supplier_name")) {
    return { append: [], written: [], skipped: 0, error: "แท็บปลายทางต้องมีคอลัมน์ชื่อซัพพลายเออร์" };
  }
  const keys = existingDestKeys(options.destRows, maps);
  const append: string[][] = [];
  const written: Record<string, string>[] = [];
  let skipped = 0;
  const seenTax = new Set(keys.tax);
  const seenName = new Set(keys.name);
  for (const supplier of options.incoming) {
    const name = normalizePartyText(supplier.supplier_name ?? "");
    if (!name) {
      skipped += 1;
      continue;
    }
    if (isDuplicateSupplier(supplier, { tax: seenTax, name: seenName })) {
      skipped += 1;
      continue;
    }
    append.push(appendRowForDest(options.destHeaders, maps, supplier));
    written.push(supplier);
    const tax = normalizeTaxId(supplier.tax_id ?? "");
    if (tax) seenTax.add(tax);
    seenName.add(name);
  }
  return { append, written, skipped };
}

export function pairDestHeaders(headers: string[], remembered?: Record<string, string>): ColumnPair[] {
  return applyRememberedPairs(pairHeaders(headers), remembered);
}
