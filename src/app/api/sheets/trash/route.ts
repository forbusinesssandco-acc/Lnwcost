import { NextResponse } from "next/server";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import {
  deleteSheetTrashFromServer,
  listSheetTrashFromServer,
  sheetTrashServerEnabled,
} from "@/lib/db/sheet-trash";

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/trash";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบก่อนอ่านถังขยะ" }, { status: 401 });
  }
  if (!sheetTrashServerEnabled()) {
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ server: false, items: [] });
  }
  try {
    const items = await listSheetTrashFromServer(session.sub);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ server: true, items });
  } catch {
    logDone(guard.requestId, route, 502);
    return NextResponse.json({ error: "อ่านถังขยะไม่สำเร็จ" }, { status: 502 });
  }
}

export async function DELETE(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/trash";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบก่อนลบ" }, { status: 401 });
  }
  const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
  if (!id) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ระบุรายการถังขยะ" }, { status: 400 });
  }
  if (!sheetTrashServerEnabled()) {
    logDone(guard.requestId, route, 503);
    return NextResponse.json({ error: "ยังไม่เปิด sync ถังขยะ" }, { status: 503 });
  }
  const removed = await deleteSheetTrashFromServer(session.sub, id);
  if (!removed) {
    logDone(guard.requestId, route, 404);
    return NextResponse.json({ error: "ไม่พบรายการ" }, { status: 404 });
  }
  logDone(guard.requestId, route, 200);
  return NextResponse.json({ ok: true });
}