import { thaiPhoneDigits } from "@/lib/format/thai-phone";

export function validateCompanyLegalName(value: string): string | null {
  return value.trim() ? null : "ใส่ชื่อบริษัท";
}

export function validateCompanyTaxId(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length !== 13) return "เลขประจำตัวผู้เสียภาษี 13 หลัก";
  return null;
}

export function validateCompanyEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return "รูปแบบอีเมลไม่ถูกต้อง";
  return null;
}

export function validateCompanyPhone(value: string): string | null {
  const digits = thaiPhoneDigits(value);
  if (!digits) return null;
  if (digits.length < 9 || digits.length > 10) return "เบอร์โทร 9–10 หลัก";
  return null;
}