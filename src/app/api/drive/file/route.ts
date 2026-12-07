import { NextResponse } from "next/server";
import { z } from "zod";
import { DriveError, trashDriveFile } from "@/lib/drive/files";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { DRIVE_ID } from "@/lib/sheets/spreadsheet-id";

const bodySchema = z.object({
  fileIds: z.array(z.string().trim().regex(DRIVE_ID)).min(1).max(100),
});

function driveFailure(error: unknown): { status: number; error: string } {
  if (error instanceof DriveError) {
    if (error.status === 401)
      return { status: 401, error: "เซสชัน Google หมดอายุ เข้าสู่ระบบใหม่" };
    if (error.status === 403)
      return { status: 403, error: "ลบไฟล์ใน Drive ไม่ได้ ออกจากระบบแล้วเข้าใหม่" };
  }
  return { status: 502, error: "ติดต่อ Google Drive ไม่ได้" };
}

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/drive/file";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนลบไฟล์",
  );
  if (session instanceof NextResponse) return session;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ไม่มีไฟล์ให้ลบ" }, { status: 400 });
  }
  const trashed: string[] = [];
  try {
    for (const fileId of parsed.data.fileIds) {
      await trashDriveFile(session.accessToken, fileId);
      trashed.push(fileId);
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ trashed });
  } catch (error) {
    const failure = driveFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error, trashed },
      { status: failure.status },
    );
  }
}
