import { NextResponse } from "next/server";
import { deviceLocalAllowed, findLocalFolderByName } from "@/lib/po/local-download-dir";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/device/folder-path";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อน",
  );
  if (session instanceof NextResponse) return session;
  if (!deviceLocalAllowed(request)) {
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ path: null });
  }
  const name = new URL(request.url).searchParams.get("name") ?? "";
  const path = findLocalFolderByName(name);
  logDone(guard.requestId, route, 200);
  return NextResponse.json({ path });
}
