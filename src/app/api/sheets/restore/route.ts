import { NextResponse } from "next/server";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { deleteSheetTrashFromServer, getSheetTrashEntry } from "@/lib/db/sheet-trash";
import type { SheetDeleteSnapshot } from "@/lib/sheets/mutate";
import { restoreOwnedDocuments } from "@/lib/sheets/google";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";
import { readRequestJsonLimited } from "@/lib/resource-limits";
import { RESTORE_BODY_MAX_BYTES, restoreBodySchema } from "@/lib/sheets/restore-body-schema";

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
  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > RESTORE_BODY_MAX_BYTES) {
    logDone(guard.requestId, route, 413);
    return NextResponse.json({ error: "ข้อมูลกู้คืนใหญ่เกินไป" }, { status: 413 });
  }
  let body: unknown = null;
  try {
    body = await readRequestJsonLimited(request, RESTORE_BODY_MAX_BYTES);
  } catch (error) {
    if (error instanceof Error && error.message === "too_large") {
      logDone(guard.requestId, route, 413);
      return NextResponse.json({ error: "ข้อมูลกู้คืนใหญ่เกินไป" }, { status: 413 });
    }
  }
  const parsed = restoreBodySchema.safeParse(body);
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
      const removed = await deleteSheetTrashFromServer(session.sub, parsed.data.trashId).catch(() => false);
      if (!removed) {
        logDone(guard.requestId, route, 500);
        return NextResponse.json(
          {
            error:
              "ข้อมูลกลับเข้าชีตแล้ว แต่ลบรายการถังขยะบนเซิร์ฟเวอร์ไม่สำเร็จ — รีเฟรชแล้วลบถาวรจากถังขยะ",
            restored: true,
            driveMissed,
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
