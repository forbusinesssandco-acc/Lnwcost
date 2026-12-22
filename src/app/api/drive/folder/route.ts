import { NextResponse } from "next/server";
import { z } from "zod";
import {
  DriveError,
  listLnwcostFolders,
  renameDriveFolder,
  resolveIssuedKindFolder,
  trashDriveFolder,
} from "@/lib/drive/files";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import {
  LNWCOST_MARKED_DRIVE_FOLDER_KINDS,
  PROJECT_DRIVE_FOLDER_KIND,
  SUPPLIER_QUOTE_DRIVE_KIND,
  projectDriveFolderTitle,
  supplierQuoteFolderTitle,
} from "@/constants/drive-folders";
import { issuedKindDriveFolderTitle } from "@/lib/po/issued-doc-labels";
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

const kindSchema = z.object({
  kind: z.enum(LNWCOST_MARKED_DRIVE_FOLDER_KINDS),
  folderId: z.string().trim().regex(DRIVE_ID).optional(),
});

function folderTitleForKind(
  kind: (typeof LNWCOST_MARKED_DRIVE_FOLDER_KINDS)[number],
): string {
  if (kind === SUPPLIER_QUOTE_DRIVE_KIND) return supplierQuoteFolderTitle();
  if (kind === PROJECT_DRIVE_FOLDER_KIND) return projectDriveFolderTitle();
  return issuedKindDriveFolderTitle(kind);
}

const renameSchema = z.object({
  folderId: z.string().trim().regex(DRIVE_ID),
  name: z.string().trim().min(1).max(200),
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
  const kind = kindSchema.safeParse(body);
  if (kind.success) {
    try {
      const saved = await resolveIssuedKindFolder(
        session.accessToken,
        kind.data.kind,
        folderTitleForKind(kind.data.kind),
        kind.data.folderId,
      );
      logDone(guard.requestId, route, 200);
      return NextResponse.json(saved);
    } catch (error) {
      const failure = driveFailure(error, "สร้างโฟลเดอร์ไม่สำเร็จ");
      logDone(guard.requestId, route, failure.status);
      return NextResponse.json({ error: failure.error }, { status: failure.status });
    }
  }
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
  logDone(guard.requestId, route, 400);
  return NextResponse.json({ error: "ชื่อโฟลเดอร์ไม่ถูกต้อง" }, { status: 400 });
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
