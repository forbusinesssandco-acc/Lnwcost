/** Digits only (Thai numbers often include spaces or dots). */
export function thaiPhoneDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/** Display Thai phone numbers with hyphen separators. */
export function formatThaiPhone(value: string): string {
  const d = thaiPhoneDigits(value);
  if (!d) return "";

  const mobile =
    d.startsWith("06") || d.startsWith("08") || d.startsWith("09") || d.length === 10;

  if (mobile) {
    if (d.length <= 3) return d;
    if (d.length <= 6) return `${d.slice(0, 3)}-${d.slice(3)}`;
    if (d.length <= 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
    return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6, 10)}`;
  }

  if (d.startsWith("02") && d.length <= 9) {
    if (d.length <= 2) return d;
    if (d.length <= 5) return `${d.slice(0, 2)}-${d.slice(2)}`;
    return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5, 9)}`;
  }

  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}-${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6, 9)}`;
}