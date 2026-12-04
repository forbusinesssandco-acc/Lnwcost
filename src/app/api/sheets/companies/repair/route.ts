import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { SheetsError, repairWorkbookDuplicates } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

const bodySchema = z.object({
  spreadsheetId: z.string().regex(/^[a-zA-Z0-9-_]{20,}$/),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/companies/repair";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบด้วย Google ก่อนตรวจชีต" }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const result = await repairWorkbookDuplicates(session.accessToken, parsed.data.spreadsheetId);
    if (!result.ok) {
      const failure = sheetsFailure(new SheetsError(result.status ?? 502));
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json({ error: failure.error }, { status: failure.status });
    }
    const removed = Object.values(result.report).reduce((sum, count) => sum + count, 0);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true, removed, report: result.report });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}