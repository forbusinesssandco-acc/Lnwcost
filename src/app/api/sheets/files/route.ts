import { NextResponse } from "next/server";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { listAppSpreadsheets } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/files";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อน",
  );
  if (session instanceof NextResponse) return session;
  const includeTrashed = new URL(request.url).searchParams.get("includeTrashed") !== "0";
  try {
    const [files, trashed] = await Promise.all([
      listAppSpreadsheets(session.accessToken, false),
      includeTrashed ? listAppSpreadsheets(session.accessToken, true) : Promise.resolve([]),
    ]);
    const trashedIds = trashed.map((file) => file.id);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      files,
      trashedIds,
    });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
