import { catalogPartyByName } from "@/lib/parties/catalog-party";
import type { PoLaunchReferenceDoc } from "@/lib/po/types";
import type { PoCatalogItem } from "@/lib/sheets/google";

export type ReferenceQuoteSuggestOption = {
  /** แถวหลักในรายการ — เลขที่ใบเสนอราคาเท่านั้น */
  name: string;
  docNumber: string;
  /** แถวรอง — ชื่อซัพพลายเออร์ */
  supplierHint: string;
  /** ค้นหาด้วยเลขที่ ชื่อซัพพลายเออร์ หรือชื่อไฟล์ */
  searchText: string;
};

function addQuoteOption(
  map: Map<string, ReferenceQuoteSuggestOption>,
  docNumber: string,
  searchParts: string[],
  supplierHint: string,
) {
  const num = docNumber.trim();
  if (!num || map.has(num)) return;
  const parts = searchParts.map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return;
  map.set(num, {
    docNumber: num,
    name: num,
    supplierHint: supplierHint.trim(),
    searchText: parts.join(" "),
  });
}

export function referenceQuoteSuggestOptions(
  referenceDocs: PoLaunchReferenceDoc[] | undefined,
  sheetQuoteRows: Record<string, string>[] | undefined,
): ReferenceQuoteSuggestOption[] {
  const map = new Map<string, ReferenceQuoteSuggestOption>();

  for (const doc of referenceDocs ?? []) {
    if (doc.docType === "bill") continue;
    const num = doc.docNumber?.trim();
    if (!num) continue;
    const seller = doc.seller?.trim() ?? "";
    addQuoteOption(map, num, [num, seller, doc.fileName ?? ""], seller);
  }

  for (const row of sheetQuoteRows ?? []) {
    if ((row.doc_type ?? "").trim() === "bill") continue;
    const num = (row.doc_number ?? "").trim();
    if (!num) continue;
    const seller = (row.supplier_name ?? "").trim();
    addQuoteOption(map, num, [num, seller], seller);
  }

  return [...map.values()].sort((left, right) => left.docNumber.localeCompare(right.docNumber, "th"));
}

export function referenceQuoteSupplierForNumber(
  options: ReferenceQuoteSuggestOption[],
  docNumber: string,
): string {
  const key = docNumber.trim();
  if (!key) return "";
  return options.find((row) => row.docNumber === key)?.supplierHint.trim() ?? "";
}

export function catalogItemsForReferenceSupplier(
  items: readonly PoCatalogItem[],
  supplierHint: string,
  partyOptions: readonly { name: string }[],
): PoCatalogItem[] {
  const hint = supplierHint.trim();
  if (!hint) return [...items];
  const canonical = catalogPartyByName(hint, partyOptions)?.name.trim() || hint;
  const accept = new Set([hint, canonical]);
  return items.filter((item) => accept.has(item.supplierName.trim()));
}