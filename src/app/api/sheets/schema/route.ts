import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { spreadsheetMatchesAppSchema } from "@/lib/sheets/google";

const bodySchema = z.object({
  ids: z.array(z.string().min(8).max(80)).max(20),
});

/** Which linked spreadsheets already use the app column schema. Read-only. */
export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/schema";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อน",
  );
  if (session instanceof NextResponse) return session;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ส่งรหัสชีตไม่ถูกต้อง" }, { status: 400 });
  }
  const ids = parsed.data.ids;
  const concurrency = 4;
  const matches: string[] = [];
  for (let start = 0; start < ids.length; start += concurrency) {
    const chunk = ids.slice(start, start + concurrency);
    const checked = await Promise.all(
      chunk.map(async (id) => {
        try {
          return (await spreadsheetMatchesAppSchema(session.accessToken, id))
            ? id
            : null;
        } catch {
          return null;
        }
      }),
    );
    for (const id of checked) {
      if (id) matches.push(id);
    }
  }
  logDone(guard.requestId, route, 200);
  return NextResponse.json({ ids: matches });
}
