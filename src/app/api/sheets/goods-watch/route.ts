import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { withSheetMutationLock } from "@/lib/db/sheet-mutation-lock";
import { z } from "zod";
import { isIsoDate } from "@/lib/goods-watch";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";
import {
  addGoodsWatch,
  listGoodsWatch,
  readPoReceiptLines,
  removeGoodsWatch,
  updateGoodsWatchDate,
} from "@/lib/sheets/goods-watch";

const isoDate = z.string().refine(isIsoDate, "วันตามของไม่ถูกต้อง");

const createSchema = z.object({
  spreadsheetId: z.string().min(1).max(200),
  id: z.string().uuid(),
  source: z.enum(["po", "manual"]),
  poRecordId: z.string().max(200).optional(),
  title: z.string().trim().min(1).max(200),
  supplierName: z.string().trim().max(200).optional(),
  followUpDate: isoDate,
});

const dateSchema = z.object({
  spreadsheetId: z.string().min(1).max(200),
  watchId: z.string().min(8).max(80),
  followUpDate: isoDate,
});

const removeSchema = z.object({
  spreadsheetId: z.string().min(1).max(200),
  watchId: z.string().min(8).max(80),
});

function sheetId(raw: string): string | null {
  return parseSpreadsheetId(raw);
}

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/goods-watch";
  const session = await requireSessionForApp(guard.requestId, route, "เข้าสู่ระบบด้วย Google ก่อนดูปฏิทิน");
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
    const items = await listGoodsWatch(session.accessToken, spreadsheetId);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ items });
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
  const session = await requireSessionForApp(guard.requestId, route, "เข้าสู่ระบบด้วย Google ก่อนเพิ่มรายการตามของ");
  if (session instanceof NextResponse) return session;
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "กรอกชื่อและวันตามของ" }, { status: 400 });
  }
  const spreadsheetId = sheetId(parsed.data.spreadsheetId);
  const poRecordId = parsed.data.poRecordId?.trim() ?? "";
  if (!spreadsheetId || (parsed.data.source === "po" && !poRecordId)) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: parsed.data.source === "po" ? "เลือกใบสั่งซื้อ" : "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  if (!isDbConfigured()) return NextResponse.json({ error: "ต้องตั้งค่า DATABASE_URL ก่อนบันทึกรายการตามของ" }, { status: 503 });
  try {
    await withSheetMutationLock(spreadsheetId, () => addGoodsWatch(session.accessToken, spreadsheetId, session.sub, {
      id: parsed.data.id,
      source: parsed.data.source,
      poRecordId: parsed.data.source === "po" ? poRecordId : "",
      title: parsed.data.title,
      supplierName: parsed.data.supplierName?.trim() ?? "",
      followUpDate: parsed.data.followUpDate,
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
  const session = await requireSessionForApp(guard.requestId, route, "เข้าสู่ระบบด้วย Google ก่อนเลื่อนวันตามของ");
  if (session instanceof NextResponse) return session;
  const parsed = dateSchema.safeParse(await request.json().catch(() => null));
  const spreadsheetId = parsed.success ? sheetId(parsed.data.spreadsheetId) : null;
  if (!parsed.success || !spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "วันตามของไม่ถูกต้อง" }, { status: 400 });
  }
  if (!isDbConfigured()) return NextResponse.json({ error: "ต้องตั้งค่า DATABASE_URL ก่อนเลื่อนวันตามของ" }, { status: 503 });
  try {
    const updated = await withSheetMutationLock(spreadsheetId, () => updateGoodsWatchDate(session.accessToken, spreadsheetId, parsed.data.watchId, parsed.data.followUpDate, session.sub));
    if (!updated) {
      logDone(guard.requestId, route, 404);
      return NextResponse.json({ error: "ไม่พบรายการตามของ" }, { status: 404 });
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
  const session = await requireSessionForApp(guard.requestId, route, "เข้าสู่ระบบด้วย Google ก่อนปิดรายการตามของ");
  if (session instanceof NextResponse) return session;
  const parsed = removeSchema.safeParse(await request.json().catch(() => null));
  const spreadsheetId = parsed.success ? sheetId(parsed.data.spreadsheetId) : null;
  if (!parsed.success || !spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ไม่พบรายการตามของ" }, { status: 400 });
  }
  if (!isDbConfigured()) return NextResponse.json({ error: "ต้องตั้งค่า DATABASE_URL ก่อนปิดรายการตามของ" }, { status: 503 });
  try {
    const removed = await withSheetMutationLock(spreadsheetId, () => removeGoodsWatch(session.accessToken, spreadsheetId, parsed.data.watchId, session.sub));
    if (!removed) {
      logDone(guard.requestId, route, 404);
      return NextResponse.json({ error: "ไม่พบรายการตามของ" }, { status: 404 });
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
