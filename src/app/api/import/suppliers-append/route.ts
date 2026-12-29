import { NextResponse } from "next/server";
import { z } from "zod";
import { ALL_MAPPABLE_FIELDS } from "@/lib/import/column-map";
import {
  appendSuppliersToUserSheet,
  ensureMainAndSyncSuppliers,
  readSourceSuppliers,
} from "@/lib/import/supplier-sheet-append";
import { IMPORT_FILE_BYTES_MAX, IMPORT_FILE_MAX } from "@/lib/import/limits";
import { parseSpreadsheetId } from "@/lib/sheets/ids";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSessionForApp } from "@/lib/security/require-legal";
import { spreadsheetMatchesAppSchema } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

const mappingSchema = z
  .array(
    z.object({
      pageTitles: z.array(z.string().min(1).max(200)).min(1).max(20),
      headers: z.array(z.string().max(200)).max(200).optional(),
      fields: z
        .array(
          z.object({
            field: z.string().refine((field) => ALL_MAPPABLE_FIELDS.includes(field)),
            sourceIndex: z.number().int().nonnegative().max(200),
            section: z.enum(["suppliers", "quotes_and_bills", "line_items", "bank_accounts"]),
          }),
        )
        .max(80),
    }),
  )
  .max(20);

const destMapSchema = z
  .array(
    z.object({
      header: z.string().max(200),
      sourceIndex: z.number().int().nonnegative().max(200),
      field: z.string().refine((field) => ALL_MAPPABLE_FIELDS.includes(field)),
    }),
  )
  .max(80);

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/import/suppliers-append";
  const session = await requireSessionForApp(
    guard.requestId,
    route,
    "เข้าสู่ระบบด้วย Google ก่อนนำเข้า",
  );
  if (session instanceof NextResponse) return session;
  try {
    const form = await request.formData();
    const kind = String(form.get("kind") ?? "");
    if (kind !== "sheet" && kind !== "xlsx") {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ทางนี้รับเฉพาะ Google Sheet และไฟล์ Excel" }, { status: 400 });
    }
    const destId = parseSpreadsheetId(String(form.get("destSpreadsheetId") ?? ""));
    const destTab = String(form.get("destTab") ?? "").trim();
    if (!destId || !destTab) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "เลือกชีตและแท็บปลายทางก่อน" }, { status: 400 });
    }
    if (await spreadsheetMatchesAppSchema(session.accessToken, destId)) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ชีตนี้เป็นชีตหลักของแอป ใช้การนำเข้าปกติ" }, { status: 400 });
    }
    let rawMappings: unknown = null;
    let rawDestMaps: unknown = null;
    try {
      rawMappings = JSON.parse(String(form.get("mappings") ?? ""));
      rawDestMaps = JSON.parse(String(form.get("destMaps") ?? ""));
    } catch {
      rawMappings = null;
    }
    const mapped = mappingSchema.safeParse(rawMappings);
    const destMaps = destMapSchema.safeParse(rawDestMaps);
    if (!mapped.success || !destMaps.success) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ยืนยันคู่คอลัมน์ก่อนนำเข้า" }, { status: 400 });
    }

    const incoming = [];
    if (kind === "sheet") {
      const sourceId = parseSpreadsheetId(String(form.get("input") ?? ""));
      if (!sourceId) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json({ error: "วางลิงก์หรือรหัส Google Sheet ที่ถูกต้อง" }, { status: 400 });
      }
      incoming.push(
        ...(await readSourceSuppliers({
          token: session.accessToken,
          kind: "sheet",
          sourceSpreadsheetId: sourceId,
          groups: mapped.data,
        })),
      );
    } else {
      const uploads = form.getAll("file").filter((item): item is File => item instanceof File);
      if (uploads.length === 0 || uploads.length > IMPORT_FILE_MAX) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json(
          { error: uploads.length ? `เลือกได้ไม่เกิน ${IMPORT_FILE_MAX} ไฟล์` : "แนบไฟล์ก่อน" },
          { status: 400 },
        );
      }
      for (const file of uploads) {
        if (file.size > IMPORT_FILE_BYTES_MAX) {
          logDone(guard.requestId, route, 413);
          return NextResponse.json({ error: `ไฟล์ ${file.name} ใหญ่เกิน 8MB` }, { status: 413 });
        }
        incoming.push(
          ...(await readSourceSuppliers({
            token: session.accessToken,
            kind: "xlsx",
            bytes: new Uint8Array(await file.arrayBuffer()),
            groups: mapped.data,
          })),
        );
      }
    }

    const appended = await appendSuppliersToUserSheet({
      token: session.accessToken,
      destSpreadsheetId: destId,
      destTab,
      destMaps: destMaps.data,
      incoming,
    });
    if (appended.error) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: appended.error }, { status: 400 });
    }

    const main = await ensureMainAndSyncSuppliers({
      token: session.accessToken,
      mainSpreadsheetId: String(form.get("mainSpreadsheetId") ?? ""),
      suppliers: appended.suppliers,
      createdBy: session.sub,
    });

    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      ok: true,
      spreadsheetId: destId,
      title: destTab,
      written: appended.written,
      skipped: appended.skipped,
      mainSpreadsheetId: main.mainSpreadsheetId,
      mainTitle: main.mainTitle,
      createdMain: main.createdMain,
    });
  } catch (error) {
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json({ error: failure.error || "นำเข้าไม่สำเร็จ" }, { status: failure.status });
  }
}
