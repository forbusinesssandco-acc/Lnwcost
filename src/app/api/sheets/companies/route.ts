import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { SheetsError, syncCompanyRecords } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";
import { buildCompanySyncRows } from "@/lib/sheets/rows";

const cleaned = (max: number) => z.string().max(max).transform((value) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim());

const companySchema = z.object({
  id: z.string().uuid(),
  legalName: cleaned(200),
  branch: cleaned(80),
  address: cleaned(500),
  phone: cleaned(40),
  taxId: cleaned(20),
  email: cleaned(120),
  buyerName: cleaned(120),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const bodySchema = z.object({
  spreadsheetId: z.string().min(8).max(120),
  companies: z.array(companySchema).min(1).max(40),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/companies";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบด้วย Google ก่อนบันทึก" }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูลบริษัทไม่ครบหรือรูปแบบผิด" }, { status: 400 });
  }
  const rows = buildCompanySyncRows(parsed.data.companies);
  try {
    const result = await syncCompanyRecords(session.accessToken, parsed.data.spreadsheetId, rows);
    if (!result.ok) {
      const failure = sheetsFailure(new SheetsError(result.status ?? 502));
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json({ error: failure.error }, { status: failure.status });
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true, count: rows.length });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}