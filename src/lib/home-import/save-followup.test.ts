import { describe, expect, it } from "vitest";
import { capturedDriveSaveNote, capturedSaveNotice, capturedSheetSaveSummary } from "@/lib/home-import/save-followup";
import type { SyncCapturedQueueResult } from "@/lib/home-import/save-to-sheet";

const outcome = (partial: Partial<SyncCapturedQueueResult>): SyncCapturedQueueResult => ({
  ok: 0,
  failed: 0,
  lastError: "",
  skippedFileNames: [],
  syncedDocIds: [],
  docOutcomes: [],
  total: 0,
  processed: 0,
  allAlreadySaved: false,
  ...partial,
});

describe("captured save follow-up copy", () => {
  it("keeps the sheet and Drive headlines used on the home stack", () => {
    expect(capturedSheetSaveSummary(outcome({ ok: 2 }))).toBe("บันทึกลงชีตแล้ว 2 ใบ");
    expect(capturedDriveSaveNote({ ok: 1, failed: 1, lastError: "x" })).toBe(
      "เก็บไฟล์ใน Drive แล้ว 1 ใบ · ไม่สำเร็จ 1 ใบ",
    );
    expect(capturedSaveNotice(outcome({ ok: 2 }), "เก็บไฟล์ใน Drive แล้ว 2 ใบ")?.headline).toBe(
      "บันทึกลงชีตแล้ว 2 ใบ · เก็บไฟล์ใน Drive แล้ว 2 ใบ",
    );
  });
});
