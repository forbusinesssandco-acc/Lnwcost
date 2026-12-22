import { NextResponse } from "next/server";
import { isLoopbackHost } from "@/lib/po/local-download-dir";
import { pickWindowsFolderOutcome } from "@/lib/po/local-device-folder";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/device/pick-folder";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อน",
  );
  if (session instanceof NextResponse) return session;
  const host = new URL(request.url).hostname;
  if (!isLoopbackHost(host)) {
    logDone(guard.requestId, route, 403);
    return NextResponse.json({ error: "เลือกโฟลเดอร์ได้เฉพาะเมื่อเปิดแอปบนเครื่องนี้" }, { status: 403 });
  }
  try {
    const outcome = await pickWindowsFolderOutcome();
    if (outcome.status === "picked") {
      logDone(guard.requestId, route, 200);
      return NextResponse.json({ path: outcome.path });
    }
    if (outcome.status === "invalid_path") {
      logDone(guard.requestId, route, 422);
      return NextResponse.json({ path: null, invalidPath: true });
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ path: null, cancelled: true });
  } catch {
    logDone(guard.requestId, route, 500);
    return NextResponse.json({ error: "เปิดหน้าต่างเลือกโฟลเดอร์ไม่ได้" }, { status: 500 });
  }
}
