import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createDriveFolder,
  findDriveFolderByName,
  DriveError,
  getDriveParent,
  listLnwcostFolders,
  renameDriveFolder,
  trashDriveFolder,
} from "@/lib/drive/files";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { DRIVE_ID, parseDriveId } from "@/lib/sheets/spreadsheet-id";

function driveFailure(
  error: unknown,
  action: string,
): { status: number; error: string } {
  if (error instanceof DriveError) {
    if (error.status === 401)
      return { status: 401, error: "เซสชัน Google หมดอายุ เข้าสู่ระบบใหม่" };
    if (error.status === 403)
      return { status: 403, error: "ใช้ Drive ไม่ได้ ออกจากระบบแล้วเข้าใหม่" };
  }
  return { status: 502, error: action };
}

export async function GET(request: Request) {
  const guard = guardRequest(request, "standard", false);
  if (guard.blocked) return guard.blocked;
  const route = "/api/drive/folder";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อน",
  );
  if (session instanceof NextResponse) return session;
  const url = new URL(request.url);
  const parentOf = url.searchParams.has("parentOf")
    ? parseDriveId(url.searchParams.get("parentOf") ?? "")
    : null;
  if (url.searchParams.has("parentOf")) {
    if (!parentOf) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ไม่พบไฟล์ใบเสนอราคา" }, { status: 400 });
    }
    try {
      const folderId = await getDriveParent(session.accessToken, parentOf);
      logDone(guard.requestId, route, 200);
      return NextResponse.json({ folderId });
    } catch (error) {
      const failure = driveFailure(error, "อ่านโฟลเดอร์ของไฟล์ไม่ได้");
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json(
        { error: failure.error },
        { status: failure.status },
      );
    }
  }
  try {
    const folders = await listLnwcostFolders(session.accessToken);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      folders: folders.map((folder) => ({
        ...folder,
        url: `https://drive.google.com/drive/folders/${folder.id}`,
      })),
    });
  } catch (error) {
    const failure = driveFailure(error, "อ่านโฟลเดอร์ใน Drive ไม่ได้");
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}

const renameSchema = z.object({
  folderId: z.string().trim().regex(DRIVE_ID),
  name: z.string().trim().min(1).max(200),
});

const createSchema = z.object({
  name: z.string().trim().min(1).max(200),
  parentId: z.string().trim().regex(DRIVE_ID).optional(),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/drive/folder";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบก่อนจัดการโฟลเดอร์",
  );
  if (session instanceof NextResponse) return session;
  const body = await request.json().catch(() => null);
  const rename = renameSchema.safeParse(body);
  if (rename.success) {
    try {
      await renameDriveFolder(
        session.accessToken,
        rename.data.folderId,
        rename.data.name,
      );
      logDone(guard.requestId, route, 200);
      return NextResponse.json({
        id: rename.data.folderId,
        name: rename.data.name,
      });
    } catch (error) {
      const failure = driveFailure(error, "เปลี่ยนชื่อโฟลเดอร์ไม่สำเร็จ");
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json(
        { error: failure.error },
        { status: failure.status },
      );
    }
  }
  const create = createSchema.safeParse(body);
  if (!create.success) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ชื่อโฟลเดอร์ไม่ถูกต้อง" }, { status: 400 });
  }
  try {
    const existing = await findDriveFolderByName(
      session.accessToken,
      create.data.name,
    );
    if (existing) {
      logDone(guard.requestId, route, 200);
      return NextResponse.json({
        id: existing.id,
        name: existing.name,
        url: `https://drive.google.com/drive/folders/${existing.id}`,
        reused: true,
      });
    }
    const saved = await createDriveFolder(
      session.accessToken,
      create.data.name,
      create.data.parentId?.trim(),
    );
    logDone(guard.requestId, route, 200);
    return NextResponse.json(saved);
  } catch (error) {
    const failure = driveFailure(error, "สร้างโฟลเดอร์ไม่สำเร็จ");
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}

export async function DELETE(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/drive/folder";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบก่อนลบโฟลเดอร์",
  );
  if (session instanceof NextResponse) return session;
  const folderId = parseDriveId(
    new URL(request.url).searchParams.get("folderId") ?? "",
  );
  if (!folderId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json({ error: "ยังไม่ได้เลือกโฟลเดอร์" }, { status: 400 });
  }
  try {
    await trashDriveFolder(session.accessToken, folderId);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const failure = driveFailure(error, "ลบโฟลเดอร์ไม่สำเร็จ");
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
