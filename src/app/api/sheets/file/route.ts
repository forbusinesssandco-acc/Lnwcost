import { NextResponse } from "next/server";
import { getUserByGoogleSub, setUserSpreadsheetId } from "@/lib/db/users";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { trashSpreadsheet } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

export async function DELETE(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/file";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนลบชีต",
  );
  if (session instanceof NextResponse) return session;
  const spreadsheetId = parseSpreadsheetId(
    new URL(request.url).searchParams.get("spreadsheetId") ?? "",
  );
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เลือกชีต" }, { status: 400 });
  }
  try {
    await trashSpreadsheet(session.accessToken, spreadsheetId);
    const user = await getUserByGoogleSub(session.sub);
    if (user?.spreadsheetId === spreadsheetId)
      await setUserSpreadsheetId(session.sub, null);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const failure = sheetsFailure(error);
    const denied = failure.status === 403 || failure.status === 404;
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      {
        error: denied
          ? "ลบชีตนี้ไม่ได้ ออกจากระบบแล้วเข้าใหม่ แล้วลองอีกครั้ง"
          : failure.error,
      },
      { status: failure.status },
    );
  }
}
