import { NextResponse } from "next/server";
import { z } from "zod";
import {
  acceptLegalTerms,
  getLegalAcceptance,
  legalCookieOptions,
  LEGAL_COOKIE_NAME,
  requiredLegalVersion,
} from "@/lib/legal/terms-acceptance.server";
import { recordActivity } from "@/lib/db/users";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";

const bodySchema = z.object({
  version: z.string().max(32),
});

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/user/terms";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบก่อน" }, { status: 401 });
  }
  const accepted = await getLegalAcceptance(session.sub);
  logDone(guard.requestId, route, 200);
  return NextResponse.json({
    requiredVersion: requiredLegalVersion(),
    acceptedVersion: accepted?.version ?? null,
    acceptedAt: accepted?.acceptedAt ?? null,
  });
}

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/user/terms";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบก่อน" }, { status: 401 });
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  try {
    const saved = await acceptLegalTerms({
      sub: session.sub,
      email: session.email,
      name: session.name,
      version: parsed.data.version,
    });
    await recordActivity({
      googleSub: session.sub,
      email: session.email,
      kind: "terms_accept",
      route,
    });
    logDone(guard.requestId, route, 200);
    const response = NextResponse.json({
      requiredVersion: requiredLegalVersion(),
      acceptedVersion: saved.version,
      acceptedAt: saved.acceptedAt,
    });
    response.cookies.set(
      LEGAL_COOKIE_NAME,
      saved.sealedCookie,
      legalCookieOptions(),
    );
    return response;
  } catch (error) {
    if (error instanceof Error && error.message === "legal_version_mismatch") {
      logDone(guard.requestId, route, 409);
      return NextResponse.json(
        {
          error: "เวอร์ชันข้อกำหนดไม่ตรงกับฉบับปัจจุบัน โปรดรีเฟรชหน้าแล้วลองใหม่",
          code: "legal_version_mismatch",
        },
        { status: 409 },
      );
    }
    console.error(
      JSON.stringify({
        legal_terms_error:
          error instanceof Error ? error.message : String(error),
      }),
    );
    logDone(guard.requestId, route, 500);
    return NextResponse.json({ error: "บันทึกไม่สำเร็จ" }, { status: 500 });
  }
}
