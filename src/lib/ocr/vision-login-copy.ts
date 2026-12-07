/** ข้อความเมื่อต้องใช้ GOOGLE_VISION_API_KEY แต่ยังไม่มีเซสชัน Google */
export const VISION_LOGIN_NOTE = "อ่านด้วย Google Vision ต้องเข้าสู่ระบบด้วย Google ก่อน";

export function visionRequiresLogin(visionConfigured: boolean, signedIn: boolean): boolean {
  return visionConfigured && !signedIn;
}