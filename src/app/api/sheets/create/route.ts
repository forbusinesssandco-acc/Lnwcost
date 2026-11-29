import { NextResponse } from "next/server";
import { z } from "zod";
import { setUserSpreadsheetId } from "@/lib/db/users";
import { defaultSheetBase } from "@/lib/sheet-title";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { activeSpreadsheetTitleNames, createSpreadsheet, uniqueSheetTitle } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

const bodySchema = z.object({
  titles: z.array(z.string().max(200)).max(100).optional(),
  title: z.string().max(200).optional(),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/create";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบด้วย Google ก่อนสร้างชีต" }, { status: 401 });
  }
  try {
    const fallback = defaultSheetBase();
    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    const requested = parsed.success ? parsed.data.title?.trim() : "";
    const base = requested || fallback;
    const title = uniqueSheetTitle(base, await activeSpreadsheetTitleNames(session.accessToken));
    const created = await createSpreadsheet(session.accessToken, title);
    await setUserSpreadsheetId(session.sub, created.spreadsheetId);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      spreadsheetId: created.spreadsheetId,
      title: created.title,
      url: `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}`,
    });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
