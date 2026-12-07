import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { SheetsError, repairWorkbookDuplicates } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

const bodySchema = z.object({
  spreadsheetId: z.string().regex(/^[a-zA-Z0-9-_]{20,}$/),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/repair";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนตรวจชีต",
  );
  if (session instanceof NextResponse) return session;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const result = await repairWorkbookDuplicates(
      session.accessToken,
      parsed.data.spreadsheetId,
    );
    if (!result.ok) {
      const failure = sheetsFailure(new SheetsError(result.status ?? 502));
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json(
        { error: failure.error },
        { status: failure.status },
      );
    }
    const removed = Object.values(result.report).reduce(
      (sum, count) => sum + count,
      0,
    );
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true, report: result.report, removed });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
