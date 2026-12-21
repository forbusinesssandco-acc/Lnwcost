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
  renameProjectTab,
} from "@/lib/sheets/projects";
import { sheetsFailure } from "@/lib/sheets/messages";
import { renameProjectDriveItems, resolveProjectSpreadsheet } from "@/lib/sheets/project-workbook";

function titleFromUrl(url: URL): string {
  // searchParams ถอดรหัสแล้ว — ถอดซ้ำจะล้มกับชื่อที่มี % (เช่น «งาน 50%»)
  return (url.searchParams.get("title") ?? "").trim();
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
    return NextResponse.json({ error: "ข้อมูลโปรเจกต์ไม่ครบ" }, { status: 400 });
  }
  if (!isProjectCostTab(title)) {
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: "โปรเจกต์ไม่ถูกต้อง" }, { status: 422 });
  }
  try {
    const project = await readProjectDetail(
      session.accessToken,
      await resolveProjectSpreadsheet(session.accessToken, spreadsheetId),
      title,
    );
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ project });
  } catch (error) {
    if (error instanceof SheetsError) {
      const failure = sheetsFailure(error);
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json({ error: failure.error }, { status: failure.status });
    }
    // ไม่พบโปรเจกต์/ชื่อไม่ถูกต้อง ไม่ใช่ความล้มเหลวของ Google — ไม่ตอบ 502
    logDone(guard.requestId, route, 404);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "อ่านไม่สำเร็จ" },
      { status: 404 },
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
    "เข้าสู่ระบบด้วย Google ก่อนเปลี่ยนชื่อ",
  );
  if (session instanceof NextResponse) return session;
  const parsed = z
    .object({
      spreadsheetId: z.string().regex(/^[a-zA-Z0-9-_]{20,}$/),
      title: z.string().trim().min(1).max(80),
      nextTitle: z.string().trim().min(1).max(80),
    })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูลโปรเจกต์ไม่ครบ" }, { status: 400 });
  }
  const { spreadsheetId, title, nextTitle } = parsed.data;
  if (!isProjectCostTab(title) || !isProjectCostTab(nextTitle)) {
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: "ชื่อโปรเจกต์สงวนหรือไม่ถูกต้อง" }, { status: 422 });
  }
  try {
    const projectSpreadsheetId = await resolveProjectSpreadsheet(session.accessToken, spreadsheetId);
    await renameProjectDriveItems(session.accessToken, projectSpreadsheetId, title, nextTitle);
    const project = await renameProjectTab(session.accessToken, projectSpreadsheetId, title, nextTitle);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true, project });
  } catch (error) {
    if (error instanceof SheetsError) {
      const failure = sheetsFailure(error);
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json({ error: failure.error }, { status: failure.status });
    }
    const message = error instanceof Error ? error.message : "เปลี่ยนชื่อโปรเจกต์ไม่สำเร็จ";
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
    return NextResponse.json({ error: "ข้อมูลโปรเจกต์ไม่ครบ" }, { status: 400 });
  }
  const { spreadsheetId, title } = parsed.data;
  if (!isProjectCostTab(title)) {
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: "โปรเจกต์ไม่ถูกต้อง" }, { status: 422 });
  }
  try {
    await deleteProject(session.accessToken, await resolveProjectSpreadsheet(session.accessToken, spreadsheetId), title);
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
