import { headerLabelTh } from "@/constants/sheet-labels";
import { appendMissingHeaders } from "@/lib/sheets/heal";

const SNAKE_FIELD = /^[a-z][a-z0-9_]*$/;

export function isSnakeFieldName(value: string): boolean {
  return SNAKE_FIELD.test(value.trim());
}

/** แถว 2 ที่อธิบายหัวคอลัมน์ภาษาไทย (ชีตใหม่) — ต้องตรงกับคำอธิบายใน headerLabelTh เป็นส่วนใหญ่ */
export function isThaiLabelRow(headerRow: string[], labelRow: string[]): boolean {
  if (headerRow.length === 0 || labelRow.length === 0) return false;
  if (!headerRow.every((cell) => isSnakeFieldName(cell))) return false;
  let matches = 0;
  let filled = 0;
  for (let index = 0; index < headerRow.length; index += 1) {
    const label = (labelRow[index] ?? "").trim();
    if (!label) continue;
    filled += 1;
    if (label === headerLabelTh(headerRow[index] ?? "")) matches += 1;
  }
  if (filled === 0) return false;
  return matches / filled >= 0.75;
}

export function sheetDataRowOffset(values: string[][]): number {
  if (values.length < 2) return 1;
  const headerRow = values[0] ?? [];
  const labelRow = values[1] ?? [];
  // Custom columns and unnamed gaps do not participate in app label detection.
  const indexes = headerRow.flatMap((name, i) => isSnakeFieldName(name) ? [i] : []);
  return isThaiLabelRow(
    indexes.map((i) => headerRow[i]!),
    indexes.map((i) => labelRow[i] ?? ""),
  ) ? 2 : 1;
}

export function headerRowsForSchema(headers: readonly string[]): string[][] {
  return [[...headers]];
}

export function thaiLabelsForHeaders(headers: readonly string[]): string[] {
  return headers.map((header) => headerLabelTh(header));
}

export function tabGridIsBlank(rows: string[][]): boolean {
  return rows.length === 0 || rows.every((row) => row.every((cell) => !cell.trim()));
}

/** แท็บว่างหรือยังไม่มีหัวคอลัมน์แรกของ schema — เขียนแถวหัวเต็มชุด */
export function schemaHeaderAnchored(rows: string[][], headers: readonly string[]): boolean {
  if (headers.length === 0) return true;
  const present = new Set((rows[0] ?? []).map((cell) => cell.trim()).filter(Boolean));
  return present.has(headers[0]!);
}

export function planSchemaHeaderWrite(
  rows: string[][],
  headers: readonly string[],
): { kind: "full"; values: string[][] } | { kind: "append"; missing: string[]; start: number } | null {
  if (tabGridIsBlank(rows) || !schemaHeaderAnchored(rows, headers)) {
    return { kind: "full", values: headerRowsForSchema(headers) };
  }
  const present = new Set((rows[0] ?? []).map((cell) => cell.trim()).filter(Boolean));
  const missing = headers.filter((header) => !present.has(header));
  if (missing.length === 0) return null;
  const start = appendMissingHeaders(rows, missing);
  return { kind: "append", missing, start };
}