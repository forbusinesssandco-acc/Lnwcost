import { NextResponse } from "next/server";
import type { DraftDocument } from "@/types/procurement";
import { syncBodySchema, draftSchema } from "@/lib/draft-schema";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { SheetsError, syncRecords } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";
import { preflightCapturedDraft } from "@/lib/sheets/captured-draft-preflight";
import { type SyncRecords } from "@/lib/sheets/rows";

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
    const prepared = preflightCapturedDraft(draft, "sync-api", {
      createdBy: session.sub,
      now: new Date().toISOString(),
    });
    if (!prepared.ok) {
      if (!batched) {
        logDone(guard.requestId, route, 422);
        return NextResponse.json(
          prepared.issues
            ? { error: prepared.error, issues: prepared.issues }
            : { error: prepared.error },
          { status: 422 },
        );
      }
      early.push({ docId: draft.docId, error: prepared.error });
      continue;
    }
    if (prepared.records) ready.push(prepared.records);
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
        catalogUpdated: result.catalogUpdated === true,
        catalogChanges: result.catalogChanges ?? [],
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
