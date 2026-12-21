import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { deleteSheetTrashFromServer, getSheetTrashEntry } from "@/lib/db/sheet-trash";
import type { SheetDeleteSnapshot } from "@/lib/sheets/mutate";
import { restoreOwnedDocuments } from "@/lib/sheets/google";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";

const snapshotSchema = z.object({
  docIds: z.array(z.string().min(1).max(300)),
  tabs: z.record(z.string(), z.array(z.record(z.string(), z.string()))),
  purchaseFolderIds: z.array(z.string()).default([]),
});

const bodySchema = z.object({
  spreadsheetId: z.string().min(20).max(200),
  snapshot: snapshotSchema,
  driveFileIds: z.array(z.string().regex(/^[a-zA-Z0-9_-]{10,128}$/)).optional(),
  trashId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/restore";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบก่อนกู้คืน",
  );
  if (session instanceof NextResponse) return session;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  const spreadsheetId = parsed.success
    ? parseSpreadsheetId(parsed.data.spreadsheetId)
    : null;
  if (!parsed.success || !spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูลกู้คืนไม่ครบ" }, { status: 400 });
  }
  try {
    let snapshot: SheetDeleteSnapshot = parsed.data.snapshot;
    let driveFileIds = parsed.data.driveFileIds ?? [];
    if (parsed.data.trashId) {
      const entry = await getSheetTrashEntry(session.sub, parsed.data.trashId);
      if (!entry) {
        logDone(guard.requestId, route, 404);
        return NextResponse.json({ error: "ไม่พบรายการในถังขยะ" }, { status: 404 });
      }
      if (parseSpreadsheetId(entry.spreadsheetId) !== spreadsheetId) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json({ error: "ชีตปลายทางไม่ตรงกับรายการถังขยะ" }, { status: 400 });
      }
      snapshot = entry.snapshot;
      driveFileIds = entry.driveFileIds;
    }
    const { driveMissed } = await restoreOwnedDocuments(
      session.accessToken,
      spreadsheetId,
      snapshot,
      driveFileIds,
    );
    if (parsed.data.trashId) {
      const removed = await deleteSheetTrashFromServer(session.sub, parsed.data.trashId);
      if (!removed) {
        logDone(guard.requestId, route, 500);
        return NextResponse.json(
          {
            error:
              "ข้อมูลกลับเข้าชีตแล้ว แต่ลบรายการถังขยะบนเซิร์ฟเวอร์ไม่สำเร็จ — รีเฟรชแล้วลบถาวรจากถังขยะ",
            restored: true,
          },
          { status: 500 },
        );
      }
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true, driveMissed });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
