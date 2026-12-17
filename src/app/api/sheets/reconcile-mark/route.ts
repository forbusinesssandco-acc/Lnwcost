import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { readReconcileMark, writeReconcileMark } from "@/lib/sheets/reconcile-mark";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";

const bodySchema = z.object({
  spreadsheetId: z.string().regex(/^[a-zA-Z0-9-_]{20,}$/),
});

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/reconcile-mark";
  const session = await requireSessionForApp(guard.requestId, route, "เข้าสู่ระบบด้วย Google ก่อนอ่านชีต");
  if (session instanceof NextResponse) return session;
  const spreadsheetId = parseSpreadsheetId(new URL(request.url).searchParams.get("spreadsheetId") ?? "");
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const done = await readReconcileMark(session.accessToken, spreadsheetId);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ done });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/reconcile-mark";
  const session = await requireSessionForApp(guard.requestId, route, "เข้าสู่ระบบด้วย Google ก่อนปรับชีต");
  if (session instanceof NextResponse) return session;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    await writeReconcileMark(session.accessToken, parsed.data.spreadsheetId);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
