import { NextResponse } from "next/server";
import { DRIVE_ATTACHED_PO_MARK } from "@/constants/drive-folders";
import { DriveError, stampDriveFileAppProperties, uploadToLnwcostFolder } from "@/lib/drive/files";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { parseDriveId } from "@/lib/sheets/spreadsheet-id";

const MAX_BYTES = 4 * 1024 * 1024;

function driveFailure(error: unknown): { status: number; error: string } {
  if (error instanceof DriveError) {
    if (error.status === 400)
      return { status: 400, error: "เลือกโฟลเดอร์ก่อนบันทึก" };
    if (error.status === 401)
      return { status: 401, error: "เซสชัน Google หมดอายุ เข้าสู่ระบบใหม่" };
    if (error.status === 403)
      return { status: 403, error: "บันทึก Drive ไม่ได้ ออกจากระบบแล้วเข้าใหม่" };
  }
  return { status: 502, error: "ติดต่อ Google Drive ไม่ได้" };
}

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/drive/upload";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนบันทึก",
  );
  if (session instanceof NextResponse) return session;
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ไม่มีไฟล์ให้บันทึก" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    logDone(guard.requestId, route, 413);
    return NextResponse.json(
      { error: "ไฟล์ใหญ่เกิน 4 MB บันทึกลง Drive ไม่ได้" },
      { status: 413 },
    );
  }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const folderId = parseDriveId(
      typeof form?.get("folderId") === "string"
        ? String(form.get("folderId"))
        : "",
    );
    if (!folderId) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json(
        { error: "เลือกโฟลเดอร์ก่อนบันทึก" },
        { status: 400 },
      );
    }
    const saved = await uploadToLnwcostFolder(session.accessToken, {
      name: file.name,
      mimeType: file.type,
      bytes,
      folderId,
    });
    const attachedPo =
      typeof form?.get("attachedPoNumber") === "string"
        ? String(form.get("attachedPoNumber")).trim()
        : "";
    if (attachedPo) {
      await stampDriveFileAppProperties(session.accessToken, saved.id, {
        lnwcost: "uploads",
        [DRIVE_ATTACHED_PO_MARK]: attachedPo,
      });
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json(saved);
  } catch (error) {
    const failure = driveFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
