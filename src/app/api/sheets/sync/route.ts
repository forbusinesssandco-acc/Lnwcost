import { NextResponse } from "next/server";
import { priceBill } from "@/lib/pricing-engine";
import { draftToPricing } from "@/lib/draft";
import type { DraftDocument } from "@/types/procurement";
import { syncBodySchema, draftSchema } from "@/lib/draft-schema";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { supplierIdFromName } from "@/lib/sheets/ids";
import { SheetsError, syncRecords } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";
import { buildSyncRecords, type SyncRecords } from "@/lib/sheets/rows";
import { issueMessages } from "@/utils/pricing-copy";

// ซิงก์ quotes/lines เท่านั้น — ห้ามเขียนแท็บ Project (CONTEXT.md § Project expense).
export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/sync";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนบันทึก",
  );
  if (session instanceof NextResponse) return session;
  const parsed = syncBodySchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    const field = parsed.error.issues[0]?.path.join(".") || "draft";
    return NextResponse.json(
      { error: `ข้อมูลเอกสารไม่ครบหรือรูปแบบผิด (${field})` },
      { status: 400 },
    );
  }
  const batched = Boolean(parsed.data.drafts);
  const incoming: DraftDocument[] = [];
  const ready: SyncRecords[] = [];
  const early: { docId: string; error: string }[] = [];

  for (const raw of parsed.data.drafts ??
    (parsed.data.draft ? [parsed.data.draft] : [])) {
    const draftResult = draftSchema.safeParse(raw);
    if (!draftResult.success) {
      const docId =
        typeof raw === "object" &&
        raw &&
        "docId" in raw &&
        typeof raw.docId === "string"
          ? raw.docId
          : "";
      if (!batched) {
        logDone(guard.requestId, route, 400);
        const field = draftResult.error.issues[0]?.path.join(".") || "draft";
        return NextResponse.json(
          { error: `ข้อมูลเอกสารไม่ครบหรือรูปแบบผิด (${field})` },
          { status: 400 },
        );
      }
      const field = draftResult.error.issues[0]?.path.join(".") || "draft";
      early.push({ docId, error: `ข้อมูลเอกสารไม่ครบหรือรูปแบบผิด (${field})` });
      continue;
    }
    incoming.push(draftResult.data);
  }

  for (const draft of incoming) {
    const pricing = priceBill(draftToPricing(draft));
    if (!draft.supplierName && pricing.lines.length === 0) {
      if (!batched) {
        logDone(guard.requestId, route, 422);
        return NextResponse.json(
          { error: "ใส่ชื่อซัพพลายเออร์ก่อนบันทึก" },
          { status: 422 },
        );
      }
      early.push({ docId: draft.docId, error: "ใส่ชื่อซัพพลายเออร์ก่อนบันทึก" });
      continue;
    }
    if (!pricing.canSync) {
      if (!batched) {
        logDone(guard.requestId, route, 422);
        return NextResponse.json(
          {
            error: issueMessages(pricing)[0] ?? "ยอดไม่ตรงบิล ยังบันทึกไม่ได้",
            issues: pricing.issues,
          },
          { status: 422 },
        );
      }
      early.push({
        docId: draft.docId,
        error: issueMessages(pricing)[0] ?? "ยอดไม่ตรงบิล ยังบันทึกไม่ได้",
      });
      continue;
    }
    ready.push(
      buildSyncRecords(draft, pricing, {
        createdBy: session.sub,
        supplierId: draft.supplierName.trim()
          ? supplierIdFromName(draft.supplierName)
          : "",
        now: new Date().toISOString(),
      }),
    );
  }

  try {
    const written = ready.length
      ? await syncRecords(
          session.accessToken,
          parsed.data.spreadsheetId,
          ready,
          session.sub,
        )
      : [];
    const results = [
      ...early.map((result) => ({
        docId: result.docId,
        ok: false,
        error: result.error,
      })),
      ...written.map((result) => ({
        docId: result.docId,
        ok: result.ok,
        unchanged: result.unchanged === true,
        error: result.ok
          ? undefined
          : sheetsFailure(new SheetsError(result.status ?? 502)).error,
      })),
    ];
    if (!batched) {
      const result = results[0];
      if (!result?.ok) {
        const status = written[0]?.status ?? 502;
        logDone(guard.requestId, route, status);
        return NextResponse.json(
          { error: result?.error ?? "ติดต่อ Google Sheets ไม่ได้" },
          { status },
        );
      }
      logDone(guard.requestId, route, 200);
      return NextResponse.json({ ok: true });
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      ok: results.every((result) => result.ok),
      results,
    });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
