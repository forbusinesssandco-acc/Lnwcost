import { NextResponse } from "next/server";
import { brand } from "@/config/brand";
import { setUserSpreadsheetId } from "@/lib/db/users";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { createSpreadsheet } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/create";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบด้วย Google ก่อนสร้างชีต" }, { status: 401 });
  }
  try {
    const title = brand.name ? `${brand.name} ข้อมูลจัดซื้อ` : "ข้อมูลจัดซื้อ";
    const created = await createSpreadsheet(session.accessToken, title);
    await setUserSpreadsheetId(session.sub, created.spreadsheetId);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      spreadsheetId: created.spreadsheetId,
      title: created.title,
      url: `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}`,
    });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error }, { status: failure.status });
  }
}
