const SHEET_UNCHANGED = "บริษัทในชีต Google การตั้งค่า และไฟล์ใน Drive ไม่เปลี่ยน";

/** คำอธิบายยืนยันออกจากระบบ — อิงจำนวนคิวจริงบนเครื่อง */
export function logoutConfirmDescription(options: {
  localCount: number;
  accountQueueCount: number;
}): string {
  const parts: string[] = [];
  if (options.localCount > 0) parts.push(`คิวก่อนเข้าสู่ระบบ ${options.localCount} รายการ`);
  if (options.accountQueueCount > 0) parts.push(`คิวซิงก์ ${options.accountQueueCount} รายการ`);
  if (parts.length === 0) {
    return `ออกจากบัญชี Google บนเครื่องนี้ ${SHEET_UNCHANGED}`;
  }
  return `ลบ${parts.join(" และ ")} กลุ่มรอบันทึก และข้อมูลค้างอื่นบนเครื่องนี้ ${SHEET_UNCHANGED}`;
}