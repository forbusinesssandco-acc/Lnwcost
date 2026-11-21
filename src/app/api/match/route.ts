import { NextResponse } from "next/server";
import { z } from "zod";
import { AiNotConfiguredError, suggestItemMatches } from "@/lib/ai/provider";
import { guardRequest, logDone } from "@/lib/security/guard";

const item = z.object({
  name: z.string().min(1).max(300),
  unit: z.string().min(1).max(40),
});

const bodySchema = z.object({
  consent: z.object({ match: z.literal(true) }),
  lines: z.array(item).min(1).max(100),
  catalog: z.array(item).max(200),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "extract", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/match";
  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ยังไม่ได้ยินยอมให้แนะนำจับคู่สินค้า หรือข้อมูลไม่ครบ" }, { status: 400 });
    }
    const suggestions = await suggestItemMatches(parsed.data.lines, parsed.data.catalog);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ suggestions });
  } catch (error) {
    if (error instanceof AiNotConfiguredError) {
      logDone(guard.requestId, route, 503);
      return NextResponse.json(
        { error: "ยังไม่ได้ตั้งค่าผู้ให้บริการ AI จึงใช้การจับคู่ในแอปอย่างเดียว" },
        { status: 503 },
      );
    }
    logDone(guard.requestId, route, 502);
    return NextResponse.json({ error: "ขอคำแนะนำไม่สำเร็จ การเทียบราคาในแอปยังใช้ได้" }, { status: 502 });
  }
}
