import { NextResponse } from "next/server";
import { z } from "zod";
import { isProjectCostTab } from "@/constants/projects";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { SheetsError } from "@/lib/sheets/google";
import {
  deleteProject,
  readProjectDetail,
  saveProjectSettings,
} from "@/lib/sheets/projects";
import { sheetsFailure } from "@/lib/sheets/messages";

const patchBodySchema = z.object({
  spreadsheetId: z.string().regex(/^[a-zA-Z0-9-_]{20,}$/),
  title: z.string().trim().min(1).max(80),
  markupPct: z.number().min(0).max(1000),
  note: z.string().max(1000).optional().default(""),
});

function titleFromUrl(url: URL): string {
  return decodeURIComponent(url.searchParams.get("title") ?? "").trim();
}

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/projects/item";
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
  const title = titleFromUrl(url);
  if (!spreadsheetId || !title) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูล Project ไม่ครบ" }, { status: 400 });
  }
  if (!isProjectCostTab(title)) {
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: "Project ไม่ถูกต้อง" }, { status: 422 });
  }
  try {
    const project = await readProjectDetail(
      session.accessToken,
      spreadsheetId,
      title,
    );
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ project });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      {
        error:
          failure.error ??
          (error instanceof Error ? error.message : "อ่านไม่สำเร็จ"),
      },
      {
        status: failure.status,
      },
    );
  }
}

export async function PATCH(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/projects/item";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนบันทึก",
  );
  if (session instanceof NextResponse) return session;
  const parsed = patchBodySchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json(
      { error: "ข้อมูล Project ไม่ครบหรือรูปแบบผิด" },
      { status: 400 },
    );
  }
  const { spreadsheetId, title, markupPct, note } = parsed.data;
  if (!isProjectCostTab(title)) {
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: "Project ไม่ถูกต้อง" }, { status: 422 });
  }
  try {
    const project = await saveProjectSettings(
      session.accessToken,
      spreadsheetId,
      title,
      { markupPct, note },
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
    const message = error instanceof Error ? error.message : "บันทึกไม่สำเร็จ";
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: message }, { status: 422 });
  }
}

export async function DELETE(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/projects/item";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนลบ",
  );
  if (session instanceof NextResponse) return session;
  const parsed = z
    .object({
      spreadsheetId: z.string().regex(/^[a-zA-Z0-9-_]{20,}$/),
      title: z.string().trim().min(1).max(80),
    })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูล Project ไม่ครบ" }, { status: 400 });
  }
  const { spreadsheetId, title } = parsed.data;
  if (!isProjectCostTab(title)) {
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: "Project ไม่ถูกต้อง" }, { status: 422 });
  }
  try {
    await deleteProject(session.accessToken, spreadsheetId, title);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
