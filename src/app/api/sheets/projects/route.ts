import { NextResponse } from "next/server";
import { z } from "zod";
import {
  DEFAULT_PROJECT_MARKUP_PCT,
  isProjectCostTab,
} from "@/constants/projects";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { createProjectTab, listProjectTabs } from "@/lib/sheets/projects";
import { readSpreadsheetTitle, SheetsError } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";
import { resolveProjectSpreadsheet } from "@/lib/sheets/project-workbook";

const postBodySchema = z.object({
  spreadsheetId: z.string().regex(/^[a-zA-Z0-9-_]{20,}$/),
  title: z.string().trim().min(1).max(80),
  markupPct: z.number().min(0).max(1000).optional(),
});

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/projects";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนอ่านชีต",
  );
  if (session instanceof NextResponse) return session;
  const url = new URL(request.url);
  const spreadsheetId = parseSpreadsheetId(
    url.searchParams.get("spreadsheetId") ?? "",
  );
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const [title, projects] = await Promise.all([
      readSpreadsheetTitle(session.accessToken, spreadsheetId),
      listProjectTabs(session.accessToken, await resolveProjectSpreadsheet(session.accessToken, spreadsheetId)),
    ]);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ title, projects });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/projects";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนบันทึก",
  );
  if (session instanceof NextResponse) return session;
  const parsed = postBodySchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json(
      { error: "ข้อมูลโครงการไม่ครบหรือรูปแบบผิด" },
      { status: 400 },
    );
  }
  const { spreadsheetId, title, markupPct } = parsed.data;
  if (!isProjectCostTab(title)) {
    logDone(guard.requestId, route, 422);
    return NextResponse.json(
      { error: "ชื่อโครงการสงวนหรือไม่ถูกต้อง" },
      { status: 422 },
    );
  }
  try {
    const project = await createProjectTab(
      session.accessToken,
      await resolveProjectSpreadsheet(session.accessToken, spreadsheetId),
      title,
      markupPct ?? DEFAULT_PROJECT_MARKUP_PCT,
    );
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true, project });
  } catch (error) {
    if (error instanceof SheetsError) {
      const failure = sheetsFailure(error);
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json(
        { error: failure.error },
        { status: failure.status },
      );
    }
    const message =
      error instanceof Error ? error.message : "สร้างโครงการไม่สำเร็จ";
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
