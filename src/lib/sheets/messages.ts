import { SheetsError } from "@/lib/sheets/google";

export function sheetsFailure(error: unknown): { status: number; error: string } {
  if (error instanceof SheetsError) {
    if (error.status === 401) return { status: 401, error: "เซสชัน Google หมดอายุ เข้าสู่ระบบใหม่" };
    if (error.status === 403)
      return {
        status: 403,
        error: "เข้าชีตไม่ได้ แชร์ให้บัญชีนี้หรือใช้บัญชีเจ้าของ",
      };
    if (error.status === 404) return { status: 404, error: "ไม่พบชีตตามลิงก์นี้" };
  }
  return { status: 502, error: "ติดต่อ Google Sheets ไม่ได้" };
}
