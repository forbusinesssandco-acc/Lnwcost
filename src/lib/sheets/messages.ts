import { SheetsError } from "@/lib/sheets/google";

export function sheetsFailure(error: unknown): { status: number; error: string } {
  if (error instanceof SheetsError) {
    if (error.status === 401) return { status: 401, error: "เซสชัน Google หมดอายุ เข้าสู่ระบบอีกครั้ง" };
    if (error.status === 403) return { status: 403, error: "ไม่มีสิทธิ์แก้ชีตนี้ หรือเอกสารนี้เป็นของบัญชีอื่น" };
    if (error.status === 404) return { status: 404, error: "ไม่พบชีตตามลิงก์นี้" };
  }
  return { status: 502, error: "ติดต่อ Google Sheets ไม่สำเร็จ" };
}
