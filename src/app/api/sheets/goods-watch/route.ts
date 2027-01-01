import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { withSheetMutationLock } from "@/lib/db/sheet-mutation-lock";
import { z } from "zod";
import { isIsoDate } from "@/lib/goods-watch";
import { WORK_STATUS_CARD_TONES } from "@/lib/work-status-card-tone";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";
import {
  addGoodsWatch,
  addWorkChecklistItem,
  addWorkEvent,
  listWorkBoard,
  readPoReceiptLines,
  removeGoodsWatch,
  removeWorkChecklistItem,
  saveWorkStatuses,
  updateGoodsWatchDate,
  updateWorkChecklistItem,
  updateWorkItem,
} from "@/lib/sheets/goods-watch";

const isoDate = z.string().refine(isIsoDate, "วันตามของไม่ถูกต้อง");

const createSchema = z.object({
  spreadsheetId: z.string().min(1).max(200),
  id: z.string().uuid(),
  source: z.enum(["po", "manual", "issued"]),
  poRecordId: z.string().max(200).optional(),
  title: z.string().trim().min(1).max(200),
  supplierName: z.string().trim().max(200).optional(),
  followUpDate: isoDate,
  statusId: z.string().trim().max(80).optional(),
  projectTitle: z.string().trim().max(80).optional(),
  docKind: z.string().trim().max(20).optional(),
  docId: z.string().trim().max(200).optional(),
  docNumber: z.string().trim().max(80).optional(),
  driveFileId: z.string().trim().max(128).optional(),
  detail: z.string().trim().max(500).optional(),
});

const dateSchema = z.object({
  spreadsheetId: z.string().min(1).max(200),
  watchId: z.string().min(8).max(80),
  followUpDate: isoDate.optional(),
  statusId: z.string().trim().max(80).optional(),
  projectTitle: z.string().trim().max(80).optional(),
  title: z.string().trim().min(1).max(200).optional(),
});

const removeSchema = z.object({
  spreadsheetId: z.string().min(1).max(200),
  watchId: z.string().min(8).max(80).optional(),
  checklistId: z.string().uuid().optional(),
});

const checklistCreate = z.object({
  spreadsheetId: z.string().min(1).max(200),
  action: z.literal("checklist"),
  id: z.string().uuid(),
  watchId: z.string().min(8).max(80),
  title: z.string().trim().min(1).max(200),
  dueDate: isoDate,
});

const eventCreate = z.object({
  spreadsheetId: z.string().min(1).max(200),
  action: z.literal("event"),
  id: z.string().uuid(),
  watchId: z.string().min(8).max(80),
  eventDate: isoDate,
  note: z.string().trim().min(1).max(300),
});

const checklistPatch = z.object({
  spreadsheetId: z.string().min(1).max(200),
  checklistId: z.string().uuid(),
  title: z.string().trim().min(1).max(200).optional(),
  dueDate: isoDate.optional(),
  done: z.boolean().optional(),
});

const statusSave = z.object({
  spreadsheetId: z.string().min(1).max(200),
  action: z.literal("statuses"),
  statuses: z.array(z.object({
    id: z.string().trim().min(1).max(80),
    label: z.string().trim().min(1).max(80),
    isDone: z.boolean(),
    tone: z.enum(WORK_STATUS_CARD_TONES).optional(),
  })).min(1).max(20),
});

function sheetId(raw: string): string | null {
  return parseSpreadsheetId(raw);
}

function dbMissing() {
  return NextResponse.json({ error: "ต้องตั้งค่า DATABASE_URL ก่อนบันทึกรายการติดตามงาน" }, { status: 503 });
}

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/goods-watch";
  const session = await requireSessionForApp(guard.requestId, route, "เข้าสู่ระบบด้วย Google ก่อนดูรายการติดตามงาน");
  if (session instanceof NextResponse) return session;
  const spreadsheetId = sheetId(new URL(request.url).searchParams.get("spreadsheetId") ?? "");
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const poRecordId = new URL(request.url).searchParams.get("poRecordId")?.trim();
    if (poRecordId) {
      const lines = await readPoReceiptLines(session.accessToken, spreadsheetId, poRecordId);
      if (!lines) {
        logDone(guard.requestId, route, 404);
        return NextResponse.json({ error: "ไม่พบใบสั่งซื้อ" }, { status: 404 });
      }
      logDone(guard.requestId, route, 200);
      return NextResponse.json({ lines });
    }
    const board = await listWorkBoard(session.accessToken, spreadsheetId);
    logDone(guard.requestId, route, 200);
    return NextResponse.json(board);
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/goods-watch";
  const session = await requireSessionForApp(guard.requestId, route, "เข้าสู่ระบบด้วย Google ก่อนเพิ่มรายการติดตามงาน");
  if (session instanceof NextResponse) return session;
  const body = await request.json().catch(() => null);
  if (!isDbConfigured()) return dbMissing();

  const checklist = checklistCreate.safeParse(body);
  if (checklist.success) {
    const spreadsheetId = sheetId(checklist.data.spreadsheetId);
    if (!spreadsheetId) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
    }
    try {
      await withSheetMutationLock(spreadsheetId, () => addWorkChecklistItem(session.accessToken, spreadsheetId, checklist.data));
      logDone(guard.requestId, route, 200);
      return NextResponse.json({ ok: true });
    } catch (error) {
      const failure = sheetsFailure(error);
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json({ error: failure.error }, { status: failure.status });
    }
  }

  const event = eventCreate.safeParse(body);
  if (event.success) {
    const spreadsheetId = sheetId(event.data.spreadsheetId);
    if (!spreadsheetId) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
    }
    try {
      await withSheetMutationLock(spreadsheetId, () => addWorkEvent(
        session.accessToken,
        spreadsheetId,
        session.email || session.name || session.sub,
        event.data,
      ));
      logDone(guard.requestId, route, 200);
      return NextResponse.json({ ok: true });
    } catch (error) {
      const failure = sheetsFailure(error);
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json({ error: failure.error }, { status: failure.status });
    }
  }

  const statuses = statusSave.safeParse(body);
  if (statuses.success) {
    const spreadsheetId = sheetId(statuses.data.spreadsheetId);
    if (!spreadsheetId) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
    }
    try {
      await withSheetMutationLock(spreadsheetId, () => saveWorkStatuses(session.accessToken, spreadsheetId, statuses.data.statuses));
      logDone(guard.requestId, route, 200);
      return NextResponse.json({ ok: true });
    } catch (error) {
      const failure = sheetsFailure(error);
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json({ error: failure.error }, { status: failure.status });
    }
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "กรอกชื่อและวันติดตาม" }, { status: 400 });
  }
  const spreadsheetId = sheetId(parsed.data.spreadsheetId);
  const poRecordId = parsed.data.poRecordId?.trim() ?? "";
  const docId = parsed.data.docId?.trim() ?? "";
  if (!spreadsheetId || ((parsed.data.source === "po" || parsed.data.source === "issued") && !docId && !poRecordId)) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: parsed.data.source === "manual" ? "ยังไม่ได้เชื่อมชีต" : "เลือกเอกสาร" }, { status: 400 });
  }
  try {
    await withSheetMutationLock(spreadsheetId, () => addGoodsWatch(session.accessToken, spreadsheetId, session.sub, {
      id: parsed.data.id,
      source: parsed.data.source,
      poRecordId: parsed.data.source === "po" || parsed.data.docKind === "po" ? (poRecordId || docId) : "",
      title: parsed.data.title,
      supplierName: parsed.data.supplierName?.trim() ?? "",
      followUpDate: parsed.data.followUpDate,
      statusId: parsed.data.statusId,
      projectTitle: parsed.data.projectTitle,
      docKind: parsed.data.docKind,
      docId: docId || poRecordId,
      docNumber: parsed.data.docNumber,
      driveFileId: parsed.data.driveFileId,
      detail: parsed.data.detail,
    }));
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}

export async function PATCH(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/goods-watch";
  const session = await requireSessionForApp(guard.requestId, route, "เข้าสู่ระบบด้วย Google ก่อนแก้รายการติดตามงาน");
  if (session instanceof NextResponse) return session;
  const body = await request.json().catch(() => null);
  if (!isDbConfigured()) return dbMissing();

  const checklist = checklistPatch.safeParse(body);
  if (checklist.success) {
    const spreadsheetId = sheetId(checklist.data.spreadsheetId);
    if (!spreadsheetId) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
    }
    try {
      const updated = await withSheetMutationLock(spreadsheetId, () => updateWorkChecklistItem(
        session.accessToken,
        spreadsheetId,
        checklist.data.checklistId,
        checklist.data,
      ));
      if (!updated) {
        logDone(guard.requestId, route, 404);
        return NextResponse.json({ error: "ไม่พบงานย่อย" }, { status: 404 });
      }
      logDone(guard.requestId, route, 200);
      return NextResponse.json({ ok: true });
    } catch (error) {
      const failure = sheetsFailure(error);
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json({ error: failure.error }, { status: failure.status });
    }
  }

  const parsed = dateSchema.safeParse(body);
  const spreadsheetId = parsed.success ? sheetId(parsed.data.spreadsheetId) : null;
  if (!parsed.success || !spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูลติดตามงานไม่ถูกต้อง" }, { status: 400 });
  }
  try {
    const onlyDate = parsed.data.followUpDate && !parsed.data.statusId && parsed.data.projectTitle == null && !parsed.data.title;
    const updated = await withSheetMutationLock(spreadsheetId, () => onlyDate
      ? updateGoodsWatchDate(session.accessToken, spreadsheetId, parsed.data.watchId, parsed.data.followUpDate!, session.sub)
      : updateWorkItem(session.accessToken, spreadsheetId, parsed.data.watchId, parsed.data));
    if (!updated) {
      logDone(guard.requestId, route, 404);
      return NextResponse.json({ error: "ไม่พบรายการติดตามงาน" }, { status: 404 });
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}

export async function DELETE(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/goods-watch";
  const session = await requireSessionForApp(guard.requestId, route, "เข้าสู่ระบบด้วย Google ก่อนลบรายการติดตามงาน");
  if (session instanceof NextResponse) return session;
  const parsed = removeSchema.safeParse(await request.json().catch(() => null));
  const spreadsheetId = parsed.success ? sheetId(parsed.data.spreadsheetId) : null;
  if (!parsed.success || !spreadsheetId || (!parsed.data.watchId && !parsed.data.checklistId)) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ไม่พบรายการติดตามงาน" }, { status: 400 });
  }
  if (!isDbConfigured()) return dbMissing();
  try {
    const removed = await withSheetMutationLock(spreadsheetId, () => parsed.data.checklistId
      ? removeWorkChecklistItem(session.accessToken, spreadsheetId, parsed.data.checklistId)
      : removeGoodsWatch(session.accessToken, spreadsheetId, parsed.data.watchId!, session.sub));
    if (!removed) {
      logDone(guard.requestId, route, 404);
      return NextResponse.json({ error: "ไม่พบรายการติดตามงาน" }, { status: 404 });
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
