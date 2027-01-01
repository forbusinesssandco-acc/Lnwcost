import { SheetsError } from "@/lib/sheets/google-sheets-client";

export function sheetsFailure(error: unknown): { status: number; error: string } {
  if (error instanceof Error && error.message === "sheet_mutation_lock_timeout") {
    return { status: 503, error: "มีผู้ใช้อื่นกำลังบันทึกชีตนี้ รอสักครู่แล้วลองใหม่" };
  }
  if (error instanceof Error && error.message === "sheet_mutation_database_required") {
    return { status: 503, error: "ต้องตั้งค่า DATABASE_URL ก่อนบันทึกรายการนี้" };
  }
  if (error instanceof SheetsError) {
    if (error.status === 401) return { status: 401, error: "เซสชัน Google หมดอายุ เข้าสู่ระบบใหม่" };
    if (error.status === 403)
      return {
        status: 403,
        error: "เข้าชีตไม่ได้ แชร์ให้บัญชีนี้หรือใช้บัญชีเจ้าของ",
      };
    if (error.status === 404) return { status: 404, error: "ไม่พบชีตตามลิงก์นี้" };
    if (error.status === 409) return { status: 409, error: "ใบนี้มีในชีตแล้ว ไม่กู้คืนซ้ำ" };
    if (error.status === 429)
      return {
        status: 429,
        error: "Google Sheets รับคำขอถี่เกินไป ข้อมูลที่เขียนไปแล้วยังอยู่ รอสักครู่แล้วลองใหม่",
      };
    if (error.status === 400 || error.status === 413)
      return { status: 502, error: "Google Sheets ปฏิเสธคำขออ่านหรือเขียนชีต ลองใหม่" };
  }
  return { status: 502, error: "ติดต่อ Google Sheets ไม่ได้" };
}
