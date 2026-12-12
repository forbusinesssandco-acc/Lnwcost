import { TAB_NAMES } from "@/constants/sheets";
import {
  RETIRED_ISSUED_ENGLISH_DOC_TAB,
  RETIRED_THAI_ISSUED_DOC_TAB,
  allIssuedDocumentTabTitles,
} from "@/lib/sheets/issued-doc-tabs";
import { sheetDataRowOffset } from "@/lib/sheets/sheet-header-rows";

export function sheetTableRows(values: string[][]): Record<string, string>[] {
  if (values.length === 0) return [];
  const headers = values[0] ?? [];
  const offset = sheetDataRowOffset(values);
  return values
    .slice(offset)
    .filter((row) => row.some((cell) => cell.trim() !== ""))
    .map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""])));
}

export function issuedSalesDocTableRows(values: Map<string, string[][]>): Record<string, string>[] {
  const rows: Record<string, string>[] = [];
  for (const title of [
    ...allIssuedDocumentTabTitles(),
    ...Object.values(RETIRED_THAI_ISSUED_DOC_TAB),
    ...Object.values(RETIRED_ISSUED_ENGLISH_DOC_TAB),
    TAB_NAMES.salesDocs,
  ]) {
    rows.push(...sheetTableRows(values.get(title) ?? []));
  }
  return rows;
}

/** รวมแถว catalog จากหลายชีต — ไม่ซ้ำตาม Drive file id */
export function dedupeIssuedCatalogRows(
  batches: Record<string, string>[],
  driveFileIdFromUrl: (url: string) => string | null,
): Record<string, string>[] {
  const seen = new Set<string>();
  const rows: Record<string, string>[] = [];
  for (const row of batches) {
    const fileId = driveFileIdFromUrl(row.drive_url ?? "");
    const key =
      fileId ??
      `${(row.doc_kind ?? "").trim()}:${(row.doc_number ?? "").trim()}:${(row.doc_id ?? "").trim()}`;
    if (!key.trim() || seen.has(key)) continue;
    seen.add(key);
    rows.push(row);
  }
  return rows;
}