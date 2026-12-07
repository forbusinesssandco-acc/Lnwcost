import { NextResponse } from "next/server";
import { recentActivity, setUserBanned } from "@/lib/db/users";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";

function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );
}

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/admin/abuse";
  const session = await requireSessionForApp(guard.requestId, route);
  if (session instanceof NextResponse) return session;
  if (!adminEmails().has(session.email.toLowerCase())) {
    logDone(guard.requestId, route, 404);
    return NextResponse.json({ error: "ไม่พบหน้านี้" }, { status: 404 });
  }
  const activity = await recentActivity(50);
  logDone(guard.requestId, route, 200);
  return NextResponse.json({ activity });
}

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/admin/abuse";
  const session = await requireSessionForApp(guard.requestId, route);
  if (session instanceof NextResponse) return session;
  if (!adminEmails().has(session.email.toLowerCase())) {
    logDone(guard.requestId, route, 404);
    return NextResponse.json({ error: "ไม่พบหน้านี้" }, { status: 404 });
  }
  const body = (await request.json().catch(() => null)) as {
    googleSub?: string;
    banned?: boolean;
  } | null;
  const googleSub = body?.googleSub?.trim() ?? "";
  if (!googleSub || typeof body?.banned !== "boolean") {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ระบุบัญชีและสถานะระงับ" }, { status: 400 });
  }
  const updated = await setUserBanned(googleSub, body.banned);
  if (!updated) {
    logDone(guard.requestId, route, 404);
    return NextResponse.json({ error: "ไม่พบบัญชีนี้ในฐานข้อมูล" }, { status: 404 });
  }
  logDone(guard.requestId, route, 200);
  return NextResponse.json({ ok: true, banned: body.banned });
}
