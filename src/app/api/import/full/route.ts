import { NextResponse } from "next/server";
import { z } from "zod";
import { defaultSheetBase } from "@/lib/sheet-title";
import { ALL_MAPPABLE_FIELDS } from "@/lib/import/column-map";
import {
  draftsFromFile,
  importDrafts,
  importSheetMapped,
  importXlsxMapped,
} from "@/lib/import/full-read";
import { IMPORT_FILE_BYTES_MAX, IMPORT_FILE_MAX } from "@/lib/import/limits";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import {
  activeSpreadsheetTitleNames,
  createSpreadsheet,
  readSpreadsheetTitle,
  spreadsheetMatchesAppSchema,
  uniqueSheetTitle,
} from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

async function destination(
  token: string,
  form: FormData,
): Promise<{ spreadsheetId: string; title: string }> {
  const mode = String(form.get("destMode") ?? "merge");
  if (mode === "merge") {
    const spreadsheetId = String(form.get("destSpreadsheetId") ?? "").trim();
    if (!spreadsheetId) throw new Error("เลือกชีตปลายทางก่อน");
    const title = (await readSpreadsheetTitle(token, spreadsheetId)).trim() || spreadsheetId;
    return { spreadsheetId, title };
  }
  const requested = String(form.get("destTitle") ?? "").trim();
  const fallback = String(form.get("sourceLabel") ?? "").trim();
  const base = requested || fallback || defaultSheetBase();
  let known: string[] = [];
  try {
    known = z
      .array(z.string().max(200))
      .max(100)
      .parse(JSON.parse(String(form.get("knownTitles") ?? "[]")));
  } catch {
    known = [];
  }
  const title = uniqueSheetTitle(base, [
    ...known,
    ...(await activeSpreadsheetTitleNames(token)),
  ]);
  return await createSpreadsheet(token, title);
}

const mappingSchema = z
  .array(
    z.object({
      pageTitles: z.array(z.string().min(1).max(200)).min(1).max(20),
      fields: z
        .array(
          z.object({
            field: z
              .string()
              .refine((field) => ALL_MAPPABLE_FIELDS.includes(field)),
            sourceIndex: z.number().int().nonnegative().max(200),
            section: z.enum([
              "suppliers",
              "quotes_and_bills",
              "line_items",
              "bank_accounts",
            ]),
          }),
        )
        .max(80),
    }),
  )
  .max(20);

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/import/full";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนนำเข้า",
  );
  if (session instanceof NextResponse) return session;
  try {
    const form = await request.formData();
    const kind = String(form.get("kind") ?? "");
    const destMode = String(form.get("destMode") ?? "merge");
    if (destMode === "merge") {
      const destId = String(form.get("destSpreadsheetId") ?? "").trim();
      const mainId = String(form.get("mainSpreadsheetId") ?? "").trim();
      const matches = destId
        ? await spreadsheetMatchesAppSchema(session.accessToken, destId)
        : false;
      if (!matches && destId !== mainId) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json(
          { error: "ชีตปลายทางหัวคอลัมน์ไม่ตรงกับระบบ สร้างชีตใหม่แทน" },
          { status: 400 },
        );
      }
    }
    const dest = await destination(session.accessToken, form);
    let written = 0;
    let skipped = 0;
    let failed = 0;
    const blocked: string[] = [];
    const savedNames: string[] = [];

    if (kind === "sheet") {
      const sourceSpreadsheetId = parseSpreadsheetId(
        String(form.get("input") ?? ""),
      );
      if (!sourceSpreadsheetId) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json(
          { error: "วางลิงก์หรือรหัส Google Sheet ที่ถูกต้อง" },
          { status: 400 },
        );
      }
      let rawMappings: unknown = null;
      try {
        rawMappings = JSON.parse(String(form.get("mappings") ?? ""));
      } catch {
        rawMappings = null;
      }
      const mapped = mappingSchema.safeParse(rawMappings);
      if (!mapped.success) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json(
          { error: "ยืนยันคู่คอลัมน์ก่อนนำเข้า" },
          { status: 400 },
        );
      }
      const result = await importSheetMapped({
        token: session.accessToken,
        sourceSpreadsheetId,
        destSpreadsheetId: dest.spreadsheetId,
        createdBy: session.sub,
        groups: mapped.data,
      });
      written = result.written;
      skipped = result.skipped;
      failed = result.failed;
      blocked.push(...result.blocked);
    } else if (kind === "xlsx") {
      const uploads = form
        .getAll("file")
        .filter((item): item is File => item instanceof File);
      if (uploads.length === 0 || uploads.length > IMPORT_FILE_MAX) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json(
          {
            error: uploads.length
              ? `เลือกได้ไม่เกิน ${IMPORT_FILE_MAX} ไฟล์`
              : "แนบไฟล์ก่อน",
          },
          { status: 400 },
        );
      }
      let rawMappings: unknown = null;
      try {
        rawMappings = JSON.parse(String(form.get("mappings") ?? ""));
      } catch {
        rawMappings = null;
      }
      const mapped = mappingSchema.safeParse(rawMappings);
      if (!mapped.success) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json({ error: "ยืนยันคู่คอลัมน์ก่อนนำเข้า" }, { status: 400 });
      }
      for (const file of uploads) {
        if (file.size > IMPORT_FILE_BYTES_MAX) {
          logDone(guard.requestId, route, 413);
          return NextResponse.json(
            { error: `ไฟล์ ${file.name} ใหญ่เกิน 8MB` },
            { status: 413 },
          );
        }
        const result = await importXlsxMapped({
          token: session.accessToken,
          bytes: new Uint8Array(await file.arrayBuffer()),
          destSpreadsheetId: dest.spreadsheetId,
          createdBy: session.sub,
          groups: mapped.data,
        });
        written += result.written;
        skipped += result.skipped;
        failed += result.failed;
        blocked.push(...result.blocked);
        if (result.written > 0) savedNames.push(file.name);
      }
    } else if (kind === "pdf" || kind === "image") {
      const uploads = form
        .getAll("file")
        .filter((item): item is File => item instanceof File);
      if (uploads.length === 0 || uploads.length > IMPORT_FILE_MAX) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json(
          {
            error: uploads.length
              ? `เลือกได้ไม่เกิน ${IMPORT_FILE_MAX} ไฟล์`
              : "แนบไฟล์ก่อน",
          },
          { status: 400 },
        );
      }
      for (const file of uploads) {
        if (file.size > IMPORT_FILE_BYTES_MAX) {
          logDone(guard.requestId, route, 413);
          return NextResponse.json(
            { error: `ไฟล์ ${file.name} ใหญ่เกิน 8MB` },
            { status: 413 },
          );
        }
        const drafts = await draftsFromFile(
          new Uint8Array(await file.arrayBuffer()),
          file.name || "upload",
          kind,
          file.type,
          String(form.get("allowAi") ?? "") === "1",
        );
        const result = await importDrafts({
          token: session.accessToken,
          spreadsheetId: dest.spreadsheetId,
          createdBy: session.sub,
          drafts,
        });
        written += result.written;
        skipped += result.skipped;
        failed += result.failed;
        blocked.push(...result.blocked);
        if (result.written > 0) savedNames.push(file.name);
      }
    } else {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ชนิดต้นทางไม่รองรับ" }, { status: 400 });
    }

    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      ok: true,
      spreadsheetId: dest.spreadsheetId,
      title: dest.title,
      written,
      skipped,
      failed,
      blocked,
      savedNames,
      duplicate: written === 0 && skipped > 0,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      /เลือกชีต|Google Sheet|ai_not_configured/.test(error.message)
    ) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json(
        {
          error:
            error.message === "ai_not_configured"
              ? "เปิดความยินยอม AI ก่อนอ่านรูป"
              : error.message,
        },
        { status: 400 },
      );
    }
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error || "นำเข้าไม่สำเร็จ" },
      { status: failure.status },
    );
  }
}
