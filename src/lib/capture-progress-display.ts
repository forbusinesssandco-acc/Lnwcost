import type { CaptureBatchProgress } from "@/lib/capture-ingest";

export const CAPTURE_PROGRESS_PHASES = [
  { id: "prepare", label: "เตรียมไฟล์", caption: "เตรียมไฟล์" },
  { id: "read", label: "อ่านข้อมูล", caption: "อ่านข้อมูล" },
  { id: "save", label: "บันทึกคิว", caption: "บันทึกข้อมูล" },
  { id: "finish", label: "เสร็จ", caption: "เสร็จแล้ว" },
] as const;

const STEP_PHASE_INDEX: Record<string, number> = {
  "เตรียมไฟล์": 0,
  "ย่อขนาดรูป": 0,
  "เริ่มนำเข้า": 0,
  "อัปโหลดลง Drive": 0,
  "เก็บไฟล์ใน Drive แล้ว": 0,
  "อ่านหัวคอลัมน์": 1,
  "อ่านข้อความ (PaddleOCR)": 1,
  "อ่านข้อความ (Vision)": 1,
  "อ่านข้อความในเครื่อง": 1,
  "อ่านตารางในไฟล์": 1,
  "แปลงเอกสาร": 1,
  "อ่านด้วย AI": 1,
  "วิเคราะห์ไฟล์และบันทึกชีต": 1,
  "อ่านไฟล์และบันทึกลงชีต": 1,
  "อ่านชีตต้นทาง": 1,
  "บันทึกลงชีตแล้ว": 3,
  "บันทึกชีตแล้ว": 3,
  "เพิ่มรายชื่อซัพพลายเออร์": 2,
  "บันทึกลงคิว": 2,
  "เสร็จแล้ว": 3,
  "ไม่สำเร็จ": 3,
};

const STEP_USER_LABEL: Record<string, string> = {
  "เตรียมไฟล์": "เตรียมไฟล์",
  "เริ่มนำเข้า": "เริ่มนำเข้า",
  "อ่านหัวคอลัมน์": "อ่านหัวคอลัมน์",
  "วิเคราะห์ไฟล์และบันทึกชีต": "วิเคราะห์ไฟล์และบันทึกชีต",
  "อ่านไฟล์และบันทึกลงชีต": "อ่านไฟล์และบันทึกลงชีต",
  "อ่านชีตต้นทาง": "อ่านชีตต้นทาง",
  "บันทึกลงชีตแล้ว": "บันทึกลงชีตแล้ว",
  "บันทึกชีตแล้ว": "บันทึกลงชีตแล้ว",
  "อัปโหลดลง Drive": "อัปโหลดไฟล์ขึ้น Drive",
  "เก็บไฟล์ใน Drive แล้ว": "เก็บไฟล์ใน Drive แล้ว",
  "เพิ่มรายชื่อซัพพลายเออร์": "เพิ่มรายชื่อซัพพลายเออร์",
  "ย่อขนาดรูป": "ปรับขนาดรูปให้เหมาะกับการอ่าน",
  "อ่านข้อความ (PaddleOCR)": "อ่านข้อความจากรูป",
  "อ่านข้อความ (Vision)": "อ่านข้อความจากรูป (ขั้นสูง)",
  "อ่านข้อความในเครื่อง": "อ่านข้อความในเครื่อง",
  "อ่านตารางในไฟล์": "อ่านตารางในไฟล์",
  "แปลงเอกสาร": "แปลงเอกสารเป็นข้อความ",
  "อ่านด้วย AI": "วิเคราะห์เอกสารด้วย AI",
  "บันทึกลงคิว": "บันทึกลงคิวรอจัดเก็บ",
  "เสร็จแล้ว": "นำเข้าเสร็จแล้ว",
  "ไม่สำเร็จ": "นำเข้าไม่สำเร็จ",
  "กำลังยกเลิก": "กำลังยกเลิกการนำเข้า",
};

export function captureProgressPhaseIndex(progress: Pick<CaptureBatchProgress, "step" | "status">): number {
  if (progress.status === "cancelling") return 1;
  const step = progress.step?.trim() ?? "";
  if (step === "กำลังยกเลิก") return 1;
  const mapped = STEP_PHASE_INDEX[step];
  if (mapped !== undefined) return mapped;
  if (progress.status === "done" || progress.status === "error") return 3;
  return 1;
}

export function captureStepUserLabel(step: string | undefined, reversing: boolean): string {
  if (reversing) return STEP_USER_LABEL["กำลังยกเลิก"]!;
  const key = step?.trim() ?? "";
  return STEP_USER_LABEL[key] ?? (key || "กำลังดำเนินการ");
}

export type CapturePhaseState = "done" | "active" | "upcoming";

export function capturePhaseState(phaseIndex: number, activePhase: number): CapturePhaseState {
  if (phaseIndex < activePhase) return "done";
  if (phaseIndex === activePhase) return "active";
  return "upcoming";
}

/** ข้อความใต้ไอคอนขั้นตอน — ขั้นที่กำลังทำแสดงรายละเอียดปัจจุบัน */
export function capturePhaseIconCaption(phaseIndex: number, activePhase: number, stepDetail: string): string {
  const phase = CAPTURE_PROGRESS_PHASES[phaseIndex];
  if (!phase) return "";
  const detail = stepDetail.trim();
  if (phaseIndex === activePhase && detail) return detail;
  return phase.caption;
}