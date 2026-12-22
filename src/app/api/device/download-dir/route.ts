import { NextResponse } from "next/server";
import { isLoopbackHost, localBrowserDownloadDir } from "@/lib/po/local-download-dir";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/device/download-dir";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อน",
  );
  if (session instanceof NextResponse) return session;
  const host = new URL(request.url).hostname;
  if (!isLoopbackHost(host)) {
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ path: null });
  }
  const path = localBrowserDownloadDir(request.headers.get("user-agent") ?? "");
  logDone(guard.requestId, route, 200);
  return NextResponse.json({ path });
}
