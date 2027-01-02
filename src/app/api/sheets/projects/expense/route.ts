import { NextResponse } from "next/server";
import { z } from "zod";
import { isDbConfigured } from "@/lib/db/client";
import { withSheetMutationLock } from "@/lib/db/sheet-mutation-lock";
import { isProjectCostTab, PROJECT_COST_HEADERS } from "@/constants/projects";
import { normalizeFlexibleDate } from "@/lib/dates";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { SheetsError } from "@/lib/sheets/google";
import {
  appendManualProjectExpense,
  deleteProjectExpenseRow,
} from "@/lib/sheets/projects";
import { sheetsFailure } from "@/lib/sheets/messages";
import { resolveProjectSpreadsheet } from "@/lib/sheets/project-workbook";

const cleaned = (max: number) =>
  z
    .string()
    .max(max)
    .transform((value) => value.trim());

const postBodySchema = z.object({
  spreadsheetId: z.string().regex(/^[a-zA-Z0-9-_]{20,}$/),
  title: cleaned(80),
  expectedCount: z.number().int().nonnegative().optional(),
  name: cleaned(500),
  quantity: z.string().max(40),
  unitExVat: z.string().max(40),
  discount: z.string().max(40).optional().default("0"),
  purchaseDate: z.preprocess(
    (value) =>
      typeof value === "string"
        ? normalizeFlexibleDate(value) || value.trim()
        : "",
    z.string().max(40),
  ),
  supplier: cleaned(200),
  note: cleaned(1000).optional().default(""),
  markupPct: z.number().min(0).max(999).optional(),
});

const deleteBodySchema = z.object({
  spreadsheetId: z.string().regex(/^[a-zA-Z0-9-_]{20,}$/),
  title: cleaned(80),
  sheetRow: z.number().int().min(2).max(50000),
  expectName: z.string().max(500),
  expectedValues: z.array(z.string().max(10_000)).length(PROJECT_COST_HEADERS.length),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/projects/expense";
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
      { error: "ข้อมูลแถวไม่ครบหรือรูปแบบผิด" },
      { status: 400 },
    );
  }
  const { spreadsheetId, title, expectedCount, ...expense } = parsed.data;
  if (!isProjectCostTab(title)) {
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: "โปรเจกต์ไม่ถูกต้อง" }, { status: 422 });
  }
  try {
    const target = await resolveProjectSpreadsheet(session.accessToken, spreadsheetId);
    const write = () => appendManualProjectExpense(session.accessToken, target, title, expense, expectedCount);
    const project = await (isDbConfigured() ? withSheetMutationLock(target, write) : write());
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
    const message = error instanceof Error ? error.message : "เพิ่มแถวไม่สำเร็จ";
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: message }, { status: 422 });
  }
}

export async function DELETE(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/projects/expense";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนลบ",
  );
  if (session instanceof NextResponse) return session;
  const parsed = deleteBodySchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูลแถวไม่ครบ" }, { status: 400 });
  }
  const { spreadsheetId, title, sheetRow, expectName, expectedValues } = parsed.data;
  if (!isProjectCostTab(title)) {
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: "โปรเจกต์ไม่ถูกต้อง" }, { status: 422 });
  }
  try {
    const target = await resolveProjectSpreadsheet(session.accessToken, spreadsheetId);
    const remove = () => deleteProjectExpenseRow(session.accessToken, target, title, sheetRow, expectName, expectedValues);
    const project = await (isDbConfigured() ? withSheetMutationLock(target, remove) : remove());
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
    const message = error instanceof Error ? error.message : "ลบแถวไม่สำเร็จ";
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
