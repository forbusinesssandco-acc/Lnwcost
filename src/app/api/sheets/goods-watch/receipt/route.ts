import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { withSheetMutationLock } from "@/lib/db/sheet-mutation-lock";
import { z } from "zod";
import { isIsoDate } from "@/lib/goods-watch";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";
import { addPoReceipt } from "@/lib/sheets/goods-watch";

const schema = z.object({
  spreadsheetId: z.string().min(1).max(200),
  receiptId: z.string().uuid(),
  poRecordId: z.string().trim().min(1).max(200),
  itemRowId: z.string().trim().min(1).max(200),
  quantity: z.number().finite().positive().max(1_000_000_000),
  unit: z.string().trim().max(50).optional(),
  receivedDate: z.string().refine(isIsoDate, "วันที่รับของไม่ถูกต้อง"),
  type: z.enum(["goods", "shipping"]),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/goods-watch/receipt";
  const session = await requireSessionForApp(guard.requestId, route, "เข้าสู่ระบบด้วย Google ก่อนบันทึกรับของ");
  if (session instanceof NextResponse) return session;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  const spreadsheetId = parsed.success ? parseSpreadsheetId(parsed.data.spreadsheetId) : null;
  if (!parsed.success || !spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูลรับของไม่ถูกต้อง" }, { status: 400 });
  }
  if (!isDbConfigured()) return NextResponse.json({ error: "ต้องตั้งค่า DATABASE_URL ก่อนบันทึกรับของ" }, { status: 503 });
  try {
    const result = await withSheetMutationLock(spreadsheetId, () => addPoReceipt(session.accessToken, spreadsheetId, session.email || session.name || session.sub, {
      ...parsed.data,
      receiptId: parsed.data.receiptId,
      unit: parsed.data.unit ?? "",
      actorSub: session.sub,
    }));
    if (result !== "ok") {
      const status = result === "not-found" ? 404 : 409;
      logDone(guard.requestId, route, status);
      return NextResponse.json({ error: result === "not-found" ? "ไม่พบรายการในใบสั่งซื้อ" : "จำนวนรับรวมเกินจำนวนที่สั่ง" }, { status });
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
