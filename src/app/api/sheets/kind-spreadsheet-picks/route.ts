import { NextResponse } from "next/server";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { spreadsheetMatchesIssuedKindSchema } from "@/lib/issued-doc";
import {
  listKindSpreadsheetPickCandidates,
  SheetsError,
} from "@/lib/sheets/google";
import type { IssuedDocKind } from "@/constants/sheets";
import { sheetsFailure } from "@/lib/sheets/messages";

function parseIdList(raw: string | null, max: number): string[] {
  if (!raw?.trim()) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const id = part.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= max) break;
  }
  return out;
}

async function validateKindSpreadsheetPicks(
  token: string,
  kind: IssuedDocKind,
  rows: { id: string; title: string }[],
): Promise<{ id: string; title: string }[]> {
  const concurrency = 8;
  const picks: { id: string; title: string }[] = [];
  for (let start = 0; start < rows.length; start += concurrency) {
    const chunk = rows.slice(start, start + concurrency);
    const checked = await Promise.all(
      chunk.map(async (row) => {
        try {
          return (await spreadsheetMatchesIssuedKindSchema(token, row.id, kind)) ? row : null;
        } catch {
          return null;
        }
      }),
    );
    for (const row of checked) {
      if (row) picks.push(row);
    }
  }
  return picks;
}

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/kind-spreadsheet-picks";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อน",
  );
  if (session instanceof NextResponse) return session;

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind")?.trim() ?? "";
  const exclude = searchParams.get("exclude")?.trim() ?? "";
  const hintIds = parseIdList(searchParams.get("hints"), 40);
  const knownIds = new Set(parseIdList(searchParams.get("known"), 80));
  const skipIds = new Set(parseIdList(searchParams.get("skip"), 200));
  if (!ISSUED_DOC_KINDS.includes(kind as (typeof ISSUED_DOC_KINDS)[number])) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ชนิดเอกสารไม่ถูกต้อง" }, { status: 400 });
  }

  try {
    const kindTyped = kind as IssuedDocKind;
    const candidates = await listKindSpreadsheetPickCandidates(session.accessToken, kind, hintIds);
    const filtered = candidates.filter((row) => row.id !== exclude);
    const byId = new Map(filtered.map((row) => [row.id, row]));

    const trusted = filtered.filter((row) => row.trusted).map((row) => ({ id: row.id, title: row.title }));
    const known = [...knownIds]
      .filter((id) => byId.has(id) && id !== exclude)
      .map((id) => {
        const row = byId.get(id)!;
        return { id: row.id, title: row.title };
      });
    const toValidate = filtered.filter(
      (row) => !row.trusted && !knownIds.has(row.id) && !skipIds.has(row.id),
    );

    const validated = await validateKindSpreadsheetPicks(session.accessToken, kindTyped, toValidate);
    const rejectedIds = toValidate
      .filter((row) => !validated.some((pick) => pick.id === row.id))
      .map((row) => row.id);

    const merged = new Map<string, { id: string; title: string }>();
    for (const row of [...trusted, ...known, ...validated]) merged.set(row.id, row);
    const picks = [...merged.values()].sort((a, b) => a.title.localeCompare(b.title, "th"));

    const checks = [
      ...validated.map((row) => ({ id: row.id, ok: true })),
      ...rejectedIds.map((id) => ({ id, ok: false })),
    ];

    logDone(guard.requestId, route, 200);
    return NextResponse.json({ picks, checks });
  } catch (error) {
    const failure = sheetsFailure(error instanceof SheetsError ? error : new SheetsError(502));
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}