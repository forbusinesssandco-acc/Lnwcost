export type NoticeKind = "success" | "info" | "warn" | "error";

export function inferNoticeKind(
  text: string,
  options?: { hasErrorDetail?: boolean },
): NoticeKind {
  if (options?.hasErrorDetail) return "error";
  if (/ไม่สำเร็จ|ผิดพลาด|ล้มเหลว/.test(text)) return "error";
  if (/ออฟไลน์|ล็อกอินก่อน|ไม่มีรายการ|ข้าม|ซ้ำ/.test(text)) return "warn";
  if (/แล้ว|ครบแล้ว|คัดลอก|ส่งออกไฟล์/.test(text)) return "success";
  return "info";
}