import { rememberIssuedDocsFromSnapshot } from "@/lib/companies/store";
import { deleteSheetTrash, isServerTrashId } from "@/lib/offline/sheet-trash";
import { invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";
import type { SheetDeleteSnapshot } from "@/lib/sheets/mutate";

export type IssuedDocCancelRollbackInput = {
  spreadsheetId: string;
  snapshot: SheetDeleteSnapshot;
  driveFileIds: string[];
  trashId?: string | null;
  localTrashId?: string;
};

export async function rollbackIssuedDocCancelDelete(
  input: IssuedDocCancelRollbackInput,
): Promise<{ ok: boolean; message: string }> {
  const serverTrashId =
    input.trashId && isServerTrashId(input.trashId) ? input.trashId.trim() : undefined;
  const response = await fetch("/api/sheets/restore", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      spreadsheetId: input.spreadsheetId,
      snapshot: input.snapshot,
      driveFileIds: input.driveFileIds,
      trashId: serverTrashId,
    }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    restored?: boolean;
    driveMissed?: number;
  };
  const sheetRestored = response.ok || data.restored === true;
  if (!sheetRestored) {
    return { ok: false, message: data.error ?? "คืนข้อมูลในชีตไม่สำเร็จ" };
  }
  invalidateSpreadsheetClientCache(input.spreadsheetId);
  await rememberIssuedDocsFromSnapshot(input.snapshot, input.driveFileIds);
  if (input.localTrashId) {
    try {
      await deleteSheetTrash(input.localTrashId);
    } catch {
      // ชีตกู้คืนแล้ว — รายการถังขยะเครื่องอาจค้างจนลบถาวร
    }
  }
  const driveNote =
    typeof data.driveMissed === "number" && data.driveMissed > 0
      ? ` — คืนไฟล์ Drive ไม่ครบ ${data.driveMissed} รายการ`
      : "";
  const partial = !response.ok && data.error ? ` — ${data.error}` : "";
  return { ok: true, message: `ยกเลิกแล้ว — คืนข้อมูลในชีตแล้ว${partial}${driveNote}` };
}