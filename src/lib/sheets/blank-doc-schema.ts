import { SALES_DOC_HEADERS, SALES_DOC_LINE_HEADERS } from "@/constants/sheets";
import type { TabGrid } from "@/lib/sheets/mutate";

const DOC_HEADER_ALIASES: Record<string, string> = {
  sales_doc_id: "doc_id",
  total: "stated_total",
};

const LINE_HEADER_ALIASES: Record<string, string> = {
  sales_doc_id: "doc_id",
  line_id: "item_row_id",
  unit_price: "printed_unit_price",
};

function rowObject(headers: string[], row: string[]): Record<string, string> {
  return Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]));
}

/** แถวหัวใบ — รองรับคอลัมน์เก่า */
export function normalizeBlankDocRecord(row: Record<string, string>): Record<string, string> {
  const next = { ...row };
  for (const [oldKey, newKey] of Object.entries(DOC_HEADER_ALIASES)) {
    if (!next[newKey]?.trim() && next[oldKey]?.trim()) next[newKey] = next[oldKey];
    delete next[oldKey];
  }
  return next;
}

/** แถวรายการ — รองรับคอลัมน์เก่า */
export function normalizeBlankDocLineRecord(row: Record<string, string>): Record<string, string> {
  const next = { ...row };
  for (const [oldKey, newKey] of Object.entries(LINE_HEADER_ALIASES)) {
    if (!next[newKey]?.trim() && next[oldKey]?.trim()) next[newKey] = next[oldKey];
    delete next[oldKey];
  }
  return next;
}

export function blankDocId(row: Record<string, string>): string {
  return (row.doc_id ?? row.sales_doc_id ?? "").trim();
}

export function blankDocLineKey(row: Record<string, string>): string {
  const line = (row.item_row_id ?? row.line_id ?? "").trim();
  return `${blankDocId(row)}:${line}`;
}

/** จัดหัวคอลัมน์+แถวให้ตรงสคีมาปัจจุบัน */
export function alignBlankDocGridToSchema(grid: TabGrid, lineLevel: boolean): TabGrid {
  const target = lineLevel ? SALES_DOC_LINE_HEADERS : SALES_DOC_HEADERS;
  const normalize = lineLevel ? normalizeBlankDocLineRecord : normalizeBlankDocRecord;
  const rows = (grid.rows ?? []).map((cells) => {
    const normalized = normalize(rowObject(grid.headers, cells));
    return target.map((header) => normalized[header] ?? "");
  });
  return { headers: [...target], rows };
}