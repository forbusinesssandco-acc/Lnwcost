import { NextResponse } from "next/server";
import { z } from "zod";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { healKindSpreadsheetMarks, SheetsError, stampKindSpreadsheet } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

const explicitSchema = z.object({
  spreadsheetId: z.string().trim().regex(/^[a-zA-Z0-9-_]{20,}$/),
  kind: z.enum(ISSUED_DOC_KINDS),
});

/** ติด appProperties lnwcostSheetKind — MCP Drive ไม่รองรับ PATCH ค่านี้ */
export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/stamp-kind-marks";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนติดเครื่องหมายชีต",
  );
  if (session instanceof NextResponse) return session;

  const body = await request.json().catch(() => null);
  const explicit = explicitSchema.safeParse(body);

  try {
    if (explicit.success) {
      const { spreadsheetId, kind } = explicit.data;
      await stampKindSpreadsheet(session.accessToken, spreadsheetId, kind);
      logDone(guard.requestId, route, 200);
      return NextResponse.json({ ok: true, results: [{ kind, spreadsheetId, status: "stamped" }] });
    }

    const results = await healKindSpreadsheetMarks(session.accessToken);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true, results });
  } catch (error) {
    const failure = sheetsFailure(error instanceof SheetsError ? error : new SheetsError(502));
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}