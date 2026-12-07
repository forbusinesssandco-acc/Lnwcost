import { NextResponse } from "next/server";
import { z } from "zod";
import { IMPORT_FILE_BYTES_MAX, IMPORT_FILE_MAX } from "@/lib/import/limits";
import {
  previewGoogleSheet,
  previewImportFiles,
} from "@/lib/import/preview-source";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { sheetsFailure } from "@/lib/sheets/messages";

const jsonSchema = z.object({
  kind: z.literal("sheet"),
  input: z.string().min(8).max(500),
  allowAi: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/import/preview";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนนำเข้า",
  );
  if (session instanceof NextResponse) return session;
  const contentType = request.headers.get("content-type") ?? "";
  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const kindRaw = String(form.get("kind") ?? "");
      const allowAi = String(form.get("allowAi") ?? "") === "1";
      const uploads = form
        .getAll("file")
        .filter((item): item is File => item instanceof File);
      if (uploads.length === 0) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json(
          { error: "แนบไฟล์ก่อนดูหัวตาราง" },
          { status: 400 },
        );
      }
      if (uploads.length > IMPORT_FILE_MAX) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json(
          { error: `เลือกได้ไม่เกิน ${IMPORT_FILE_MAX} ไฟล์` },
          { status: 400 },
        );
      }
      const kind =
        kindRaw === "xlsx" || kindRaw === "pdf" || kindRaw === "image"
          ? kindRaw
          : null;
      if (!kind) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json({ error: "ชนิดไฟล์ไม่รองรับ" }, { status: 400 });
      }
      const files: { bytes: Uint8Array; name: string }[] = [];
      for (const file of uploads) {
        if (file.size > IMPORT_FILE_BYTES_MAX) {
          logDone(guard.requestId, route, 413);
          return NextResponse.json(
            { error: `ไฟล์ ${file.name || "upload"} ใหญ่เกิน 8MB` },
            { status: 413 },
          );
        }
        files.push({
          bytes: new Uint8Array(await file.arrayBuffer()),
          name: file.name || "upload",
        });
      }
      const preview = await previewImportFiles(kind, files, allowAi);
      logDone(guard.requestId, route, 200);
      return NextResponse.json(preview);
    }

    const parsed = jsonSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json(
        { error: "ส่งลิงก์ชีตหรือไฟล์มาให้ครบ" },
        { status: 400 },
      );
    }
    const preview = await previewGoogleSheet(
      session.accessToken,
      parsed.data.input,
      parsed.data.allowAi,
    );
    logDone(guard.requestId, route, 200);
    return NextResponse.json(preview);
  } catch (error) {
    if (error instanceof Error && error.message.includes("Google Sheet")) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      {
        error:
          failure.error ||
          (error instanceof Error ? error.message : "ดูหัวตารางไม่สำเร็จ"),
      },
      { status: failure.status },
    );
  }
}
