import { NextResponse } from "next/server";
import { z } from "zod";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { isDbConfigured } from "@/lib/db/client";
import { withSheetMutationLock } from "@/lib/db/sheet-mutation-lock";
import { insertSheetTrashEntry } from "@/lib/db/sheet-trash";
import { deleteOwnedDocuments } from "@/lib/sheets/google";
import { docIdsFromDeleteSnapshot, unlinkWorkItemsForDocs } from "@/lib/sheets/goods-watch";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { sheetsFailure } from "@/lib/sheets/messages";

const bodySchema = z.object({
  spreadsheetId: z.string().min(20).max(200),
  docIds: z
    .array(z.string().regex(/^[a-zA-Z0-9:_-]{8,80}$/))
    .min(1)
    .max(100),
  driveFileIds: z
    .array(z.string().regex(/^[a-zA-Z0-9_-]{10,128}$/))
    .max(100)
    .optional(),
  driveByDocId: z.record(z.string().max(80), z.string().regex(/^[a-zA-Z0-9_-]{10,128}$/)).optional(),
  workbookOnly: z.boolean().optional(),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/sheets/delete";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบก่อนลบเอกสาร",
  );
  if (session instanceof NextResponse) return session;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  const spreadsheetId = parsed.success
    ? parseSpreadsheetId(parsed.data.spreadsheetId)
    : null;
  if (!parsed.success || !spreadsheetId) {
    logDone(guard.requestId, route, 400);
    return NextResponse.json(
      { error: "เลือกเอกสารที่จะลบให้ถูกต้อง" },
      { status: 400 },
    );
  }
  try {
    const { removed, snapshot } = await deleteOwnedDocuments(
      session.accessToken,
      spreadsheetId,
      parsed.data.docIds,
      session.sub,
      { workbookOnly: parsed.data.workbookOnly },
    );
    const files = parsed.data.workbookOnly ? [] : parsed.data.driveFileIds ?? [];
    if (snapshot && parsed.data.driveByDocId) {
      snapshot.driveByDocId = Object.fromEntries(Object.entries(parsed.data.driveByDocId)
        .filter(([docId, id]) => snapshot.docIds.includes(docId) && files.includes(id)));
    }
    if (snapshot) {
      const docIds = docIdsFromDeleteSnapshot(snapshot);
      if (docIds.length > 0) {
        const unlink = () => unlinkWorkItemsForDocs(session.accessToken, spreadsheetId, docIds);
        await (isDbConfigured() ? withSheetMutationLock(spreadsheetId, unlink) : unlink()).catch(() => undefined);
      }
    }
    let trashId: string | null = null;
    if (snapshot) {
      trashId = await insertSheetTrashEntry({
        googleSub: session.sub,
        spreadsheetId,
        snapshot,
        driveFileIds: snapshot.driveByDocId ? Object.values(snapshot.driveByDocId) : files,
      });
    }
    logDone(guard.requestId, route, 200);
    return NextResponse.json({ removed, snapshot, trashId });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error },
      { status: failure.status },
    );
  }
}
