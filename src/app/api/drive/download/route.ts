import { NextResponse } from "next/server";
import { DriveError, downloadDriveFile } from "@/lib/drive/files";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { parseDriveId } from "@/lib/sheets/spreadsheet-id";

function driveFailure(error: unknown): { status: number; error: string } {
  if (error instanceof DriveError) {
    if (error.status === 401)
      return { status: 401, error: "เซสชัน Google หมดอายุ เข้าสู่ระบบใหม่" };
    if (error.status === 403) return { status: 403, error: "ดาวน์โหลดไฟล์นี้ไม่ได้" };
    if (error.status === 404) return { status: 404, error: "ไม่พบไฟล์ใน Drive" };
  }
  return { status: 502, error: "ดาวน์โหลดจาก Drive ไม่ได้" };
}

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/drive/download";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนดาวน์โหลด",
  );
  if (session instanceof NextResponse) return session;
  const fileId = parseDriveId(
    new URL(request.url).searchParams.get("fileId") ?? "",
  );
  if (!fileId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ไม่พบไฟล์" }, { status: 400 });
  }
  try {
    const file = await downloadDriveFile(session.accessToken, fileId);
    const copy = new Uint8Array(file.bytes.byteLength);
    copy.set(file.bytes);
    const rawType = file.mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
    const token = /^[a-z0-9][a-z0-9.+-]*\/[a-z0-9][a-z0-9.+-]*$/.test(rawType);
    const active =
      rawType === "text/html" ||
      rawType === "image/svg+xml" ||
      rawType === "application/xhtml+xml";
    logDone(guard.requestId, route, 200);
    return new NextResponse(copy, {
      headers: {
        "Content-Type": token && !active ? rawType : "application/octet-stream",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(file.name)}"`,
      },
    });
  } catch (error) {
    const failure = driveFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
