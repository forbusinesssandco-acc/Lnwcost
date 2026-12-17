export function validateHomeImportGroupName(value: string): string | null {
  if (value.trim().length > 120) return "ชื่อยาวเกิน 120 ตัวอักษร";
  return null;
}