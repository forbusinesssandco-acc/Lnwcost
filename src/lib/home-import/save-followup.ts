import { getQueueItem } from "@/lib/offline/db";
import { uploadCapturedQueueToDrive } from "@/lib/home-import/upload-captured-drive";
import type { SyncCapturedQueueResult } from "@/lib/home-import/save-to-sheet";

export function capturedSheetSaveSummary(outcome: SyncCapturedQueueResult): string {
  const savedNew = outcome.docOutcomes.filter((doc) => doc.kind === "saved").length;
  const catalog = outcome.docOutcomes.filter((doc) => doc.kind === "catalog").length;
  if (outcome.processed < outcome.total) {
    const parts = [`ยืนยันผลแล้ว ${outcome.processed} จาก ${outcome.total} ใบ`, `บันทึกได้ ${outcome.ok} ใบ`];
    if (outcome.skippedFileNames.length) parts.push(`ข้ามซ้ำ ${outcome.skippedFileNames.length} ใบ`);
    if (outcome.failed) parts.push(`ไม่สำเร็จ ${outcome.failed} ใบ`);
    parts.push(`รอตรวจสอบหรือบันทึก ${outcome.total - outcome.processed} ใบ`);
    return parts.join(" · ");
  }
  if (outcome.failed === 0) {
    const parts: string[] = [];
    if (savedNew > 0) parts.push(`บันทึกลงชีตแล้ว ${savedNew} ใบ`);
    if (catalog > 0) parts.push(`อัปเดตข้อมูลในชีต ${catalog} ใบ`);
    if (parts.length > 0) return parts.join(" · ");
    return `บันทึกลงชีตแล้ว ${outcome.ok} ใบ`;
  }
  return `บันทึกได้ ${outcome.ok} ใบ · ไม่สำเร็จ ${outcome.failed} ใบ`;
}

export function capturedDriveSaveNote(driveOutcome: {
  ok: number;
  failed: number;
  lastError: string;
}): string {
  if (driveOutcome.ok > 0 && driveOutcome.failed === 0) {
    return `เก็บไฟล์ใน Drive แล้ว ${driveOutcome.ok} ใบ`;
  }
  if (driveOutcome.ok > 0) {
    return `เก็บไฟล์ใน Drive แล้ว ${driveOutcome.ok} ใบ · ไม่สำเร็จ ${driveOutcome.failed} ใบ`;
  }
  if (driveOutcome.failed > 0) {
    return driveOutcome.lastError || "อัปโหลด Drive ไม่สำเร็จ";
  }
  return "";
}

export async function uploadSyncedCapturedQueueToDrive(options: {
  accountId: string;
  queueIds: string[];
  onlyQueueIds: string[] | null;
  syncedDocIds: string[];
}): Promise<string> {
  const syncedDocSet = new Set(options.syncedDocIds);
  const uploadIds: string[] = [];
  const idsToSave = options.onlyQueueIds ?? options.queueIds;
  for (const id of idsToSave) {
    const item = await getQueueItem(id);
    if (item && syncedDocSet.has(item.draft.docId)) uploadIds.push(id);
  }
  const driveOutcome = await uploadCapturedQueueToDrive({
    accountId: options.accountId,
    queueIds: uploadIds,
  });
  return capturedDriveSaveNote(driveOutcome);
}

export function capturedSaveNotice(outcome: SyncCapturedQueueResult, driveNote: string): {
  headline: string;
  driveFailed: boolean;
  detail: string;
} | null {
  if (!(outcome.ok > 0 || outcome.failed > 0 || outcome.lastError || driveNote)) return null;
  const summary = capturedSheetSaveSummary(outcome);
  const headline = driveNote ? `${summary} · ${driveNote}` : summary;
  const driveFailed = driveNote.includes("ไม่สำเร็จ") || driveNote === "อัปโหลด Drive ไม่สำเร็จ";
  const detail = [outcome.lastError, driveFailed ? driveNote : ""].filter(Boolean).join("\n");
  return { headline, driveFailed, detail };
}
