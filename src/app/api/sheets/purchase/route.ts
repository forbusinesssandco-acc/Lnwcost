import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import {
  listPurchasePresence,
  recordPurchase,
  revertPurchaseRecord,
} from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

const revertBodySchema = z.object({
  spreadsheetId: z.string().min(1).max(200),
  purchaseId: z.string().min(8).max(200),
});

const purchaseBodySchema = z.object({
  spreadsheetId: z.string().min(1).max(200),
  docId: z.string().min(1).max(200),
  purchasedAt: z.string().min(4).max(40),
  itemRowIds: z.array(z.string().min(1).max(200)).max(500).optional(),
  itemQty: z.record(z.string().min(1).max(80), z.string().max(40)).optional(),
  includeVat: z.boolean().optional(),
  poNumber: z.string().max(80).optional(),
  folderUrl: z.string().max(500).optional(),
  note: z.string().max(500).optional(),
});

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/purchase";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนอ่านประวัติซื้อ",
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
    const presence = await listPurchasePresence(
      session.accessToken,
      spreadsheetId,
      session.sub,
    );
    logDone(guard.requestId, route, 200);
    return NextResponse.json(presence);
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}

export async function DELETE(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/purchase";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนย้อนการซื้อ",
  );
  if (session instanceof NextResponse) return session;
  const parsed = revertBodySchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูลย้อนการซื้อไม่ครบ" }, { status: 400 });
  }
  const spreadsheetId = parseSpreadsheetId(parsed.data.spreadsheetId);
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const result = await revertPurchaseRecord(
      session.accessToken,
      spreadsheetId,
      {
        purchaseId: parsed.data.purchaseId,
        createdBy: session.sub,
      },
    );
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true, lineCount: result.lineCount });
  } catch (error) {
    const status =
      error instanceof Error &&
      "status" in error &&
      typeof (error as { status?: unknown }).status === "number"
        ? (error as { status: number }).status
        : null;
    if (status === 404 || status === 403) {
      logDone(guard.requestId, route, status);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "ย้อนการซื้อไม่สำเร็จ" },
        { status },
      );
    }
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
  const route = "/api/sheets/purchase";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนบันทึกการซื้อ",
  );
  if (session instanceof NextResponse) return session;
  const parsed = purchaseBodySchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูลการซื้อไม่ครบ" }, { status: 400 });
  }
  const spreadsheetId = parseSpreadsheetId(parsed.data.spreadsheetId);
  if (!spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เชื่อมชีต" }, { status: 400 });
  }
  try {
    const selecting = parsed.data.itemRowIds != null;
    const result = await recordPurchase(session.accessToken, spreadsheetId, {
      sourceDocId: parsed.data.docId,
      createdBy: session.sub,
      purchasedAt: parsed.data.purchasedAt,
      itemRowIds: selecting ? parsed.data.itemRowIds : null,
      qtyByItemRowId: parsed.data.itemQty,
      includeVat: parsed.data.includeVat,
      poNumber: parsed.data.poNumber,
      folderUrl: parsed.data.folderUrl,
      note: parsed.data.note,
    });
    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      ok: true,
      purchaseId: result.purchaseId,
      unchanged: result.unchanged,
      duplicate: result.unchanged,
      scope: result.scope,
      lineCount: result.lineCount,
    });
  } catch (error) {
    const status =
      error instanceof Error &&
      "status" in error &&
      typeof (error as { status?: unknown }).status === "number"
        ? (error as { status: number }).status
        : null;
    if (status === 404 || status === 422) {
      logDone(guard.requestId, route, status);
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "บันทึกการซื้อไม่สำเร็จ" },
        { status },
      );
    }
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
