import { NextResponse } from "next/server";
import { priceBill } from "@/lib/pricing-engine";
import { draftToPricing } from "@/lib/draft";
import { syncBodySchema } from "@/lib/draft-schema";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { supplierIdFromName } from "@/lib/sheets/ids";
import { healSpreadsheet, upsertDocument } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";
import { buildSyncRecords } from "@/lib/sheets/rows";
import { issueMessages } from "@/utils/pricing-copy";

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/sync";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบด้วย Google ก่อนซิงก์" }, { status: 401 });
  }
  const parsed = syncBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูลเอกสารไม่ครบหรือรูปแบบไม่ถูกต้อง" }, { status: 400 });
  }
  const draft = parsed.data.draft;
  if (!draft.supplierName) {
    logDone(guard.requestId, route, 422);
    return NextResponse.json({ error: "ใส่ชื่อซัพพลายเออร์ก่อนซิงก์" }, { status: 422 });
  }
  const pricing = priceBill(draftToPricing(draft));
  if (!pricing.canSync) {
    logDone(guard.requestId, route, 422);
    return NextResponse.json(
      { error: issueMessages(pricing)[0] ?? "ยอดยังไม่ตรงบิล จึงยังไม่ซิงก์", issues: pricing.issues },
      { status: 422 },
    );
  }
  try {
    await healSpreadsheet(session.accessToken, parsed.data.spreadsheetId);
    const records = buildSyncRecords(draft, pricing, {
      createdBy: session.sub,
      supplierId: supplierIdFromName(draft.supplierName),
      now: new Date().toISOString(),
    });
    await upsertDocument(session.accessToken, parsed.data.spreadsheetId, records, session.sub);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
