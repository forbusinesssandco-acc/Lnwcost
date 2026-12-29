import * as XLSX from "xlsx";
import type { HeaderPage } from "@/lib/import/column-map";

/** หัวคอลัมน์ + ตัวอย่างแถวสำหรับจับคู่ — ไม่โหลดชีตทั้งก้อน */
export const XLSX_HEADER_PREVIEW_SHEET_ROWS = 6;

export function xlsxHeaderPages(bytes: Uint8Array): HeaderPage[] {
  const book = XLSX.read(bytes, { type: "array", sheetRows: XLSX_HEADER_PREVIEW_SHEET_ROWS });
  return book.SheetNames.map((name) => {
    const sheet = book.Sheets[name];
    if (!sheet) return { id: name, title: name, headers: [] as string[] };
    const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: "", raw: false }) as string[][];
    const headers = (rows[0] ?? []).map((cell) => String(cell ?? ""));
    const sampleRows = rows.slice(1, 6).map((row) => row.map((cell) => String(cell ?? "")));
    return { id: name, title: name, headers, sampleRows };
  }).filter((page) => page.headers.some((header) => header.trim()));
}