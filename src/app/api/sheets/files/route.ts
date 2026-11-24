import { NextResponse } from "next/server";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { listAppSpreadsheets } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/files";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบด้วย Google ก่อน" }, { status: 401 });
  }
  try {
    const [files, trashed] = await Promise.all([
      listAppSpreadsheets(session.accessToken, false),
      listAppSpreadsheets(session.accessToken, true),
    ]);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ files, trashedIds: trashed.map((file) => file.id) });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
