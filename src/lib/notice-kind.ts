export type NoticeKind = "success" | "info" | "warn" | "error";

/** Drive สำเร็จแต่ชีตไม่ผ่าน — ห้ามจับเป็น success แค่เพราะมีคำว่า «แล้ว» */
function isSheetSaveFailure(text: string): boolean {
  if (/บันทึกในเครื่องแล้ว\s*ส่งชีตไม่สำเร็จ/.test(text)) return true;
  if (/บันทึกชีตไม่สำเร็จ|บันทึกลงชีตไม่/.test(text)) return true;
  if (/เก็บใน Drive แล้ว\s*·\s*ชีต:/.test(text)) return true;
  if (/เก็บไฟล์ใน Drive แล้ว\s*·\s*ไม่มี/.test(text)) return true;
  if (/บันทึกรายการเอกสาร:\s*[^·]+(?:ไม่|ผิด|ไม่ครบ)/.test(text)) return true;
  return /ชีต:\s*[^·\n]*(?:ไม่ครบ|รูปแบบผิด|ไม่ได้)/.test(text);
}

export function inferNoticeKind(
  text: string,
  options?: { hasErrorDetail?: boolean },
): NoticeKind {
  if (options?.hasErrorDetail) return "error";
  if (isSheetSaveFailure(text)) return "error";
  if (/ไม่สำเร็จ|ผิดพลาด|ล้มเหลว|ไม่ได้(?!\s*ที่)/.test(text)) return "error";
  if (/ออฟไลน์|ล็อกอินก่อน|ไม่มีรายการ|ข้าม|ซ้ำ/.test(text)) return "warn";
  if (/แล้ว|ครบแล้ว|คัดลอก|ส่งออกไฟล์/.test(text)) return "success";
  return "info";
}