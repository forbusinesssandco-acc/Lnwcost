import { DATABASE_SHEET_TITLE } from "@/lib/sheet-title";

/** สร้างชีตฐานข้อมูลรวมใน Drive แล้วผูกกับบัญชีผู้ใช้ */
export async function createLinkedSpreadsheet(
  title = DATABASE_SHEET_TITLE,
): Promise<{ spreadsheetId: string; title: string } | { error: string }> {
  const response = await fetch("/api/sheets/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string; spreadsheetId?: string; title?: string };
  if (!response.ok || !data.spreadsheetId) {
    return { error: data.error ?? "สร้างชีตไม่สำเร็จ" };
  }
  return { spreadsheetId: data.spreadsheetId, title: data.title?.trim() || title };
}