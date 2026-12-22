import { headerLabelTh } from "@/constants/sheet-labels";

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