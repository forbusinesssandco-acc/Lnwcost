import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import {
  SheetsError,
  migrateAllAppSpreadsheetsColumnOrder,
  migrateWorkbookColumnOrder,
} from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

const bodySchema = z.union([
  z.object({
    spreadsheetId: z.string().regex(/^[a-zA-Z0-9-_]{20,}$/),
  }),
  z.object({ all: z.literal(true) }),
]);

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/reorder-columns";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนปรับชีต",
  );
  if (session instanceof NextResponse) return session;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const result =
      "all" in parsed.data
        ? await migrateAllAppSpreadsheetsColumnOrder(session.accessToken)
        : await migrateWorkbookColumnOrder(session.accessToken, parsed.data.spreadsheetId);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true, spreadsheets: result.spreadsheets });
  } catch (error) {
    const failure = sheetsFailure(error instanceof SheetsError ? error : error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}