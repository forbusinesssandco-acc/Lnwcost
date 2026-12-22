import { NextResponse } from "next/server";
import { isLoopbackHost } from "@/lib/po/local-download-dir";
import { writePdfToLocalFolder } from "@/lib/po/local-device-folder";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/device/save-pdf";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อน",
  );
  if (session instanceof NextResponse) return session;
  const host = new URL(request.url).hostname;
  if (!isLoopbackHost(host)) {
    logDone(guard.requestId, route, 403);
    return NextResponse.json({ error: "บันทึกลงเครื่องได้เฉพาะเมื่อเปิดแอปบนเครื่องนี้" }, { status: 403 });
  }
  const form = await request.formData();
  const folder = String(form.get("folder") ?? "");
  const fileName = String(form.get("fileName") ?? "");
  const file = form.get("file");
  if (!(file instanceof Blob) || file.size === 0) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ไม่มีไฟล์ PDF" }, { status: 400 });
  }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const path = writePdfToLocalFolder(folder, fileName, bytes);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ path });
  } catch {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "บันทึก PDF ลงโฟลเดอร์ไม่ได้" }, { status: 400 });
  }
}
