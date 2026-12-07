import { NextResponse } from "next/server";
import { z } from "zod";
import { copyDriveFileToFolder, DriveError } from "@/lib/drive/files";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { DRIVE_ID } from "@/lib/sheets/spreadsheet-id";

const bodySchema = z.object({
  fileId: z.string().trim().regex(DRIVE_ID),
  parentFolderId: z.string().trim().regex(DRIVE_ID),
  name: z.string().trim().min(1).max(200).optional(),
});

function driveFailure(error: unknown): { status: number; error: string } {
  if (error instanceof DriveError) {
    if (error.status === 401)
      return { status: 401, error: "เซสชัน Google หมดอายุ เข้าสู่ระบบใหม่" };
    if (error.status === 403)
      return { status: 403, error: "ใช้ Drive ไม่ได้ ออกจากระบบแล้วเข้าใหม่" };
    if (error.status === 404) return { status: 404, error: "ไม่พบไฟล์ต้นฉบับ" };
  }
  return { status: 502, error: "คัดลอกไฟล์ไม่สำเร็จ" };
}

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/drive/copy";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อน",
  );
  if (session instanceof NextResponse) return session;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ข้อมูลคัดลอกไม่ครบ" }, { status: 400 });
  }
  try {
    const saved = await copyDriveFileToFolder(
      session.accessToken,
      parsed.data.fileId,
      parsed.data.parentFolderId,
      parsed.data.name,
    );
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
