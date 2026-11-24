import { NextResponse } from "next/server";
import { z } from "zod";
import { brand } from "@/config/brand";
import { setUserSpreadsheetId } from "@/lib/db/users";
import {
  commitGoogleSheetImport,
  commitPdfOrImageImport,
  commitXlsxImport,
  type CommitMapping,
} from "@/lib/import/commit-source";
import { IMPORT_FILE_BYTES_MAX, IMPORT_FILE_MAX } from "@/lib/import/limits";
import { guardRequest, logDone } from "@/lib/security/guard";
import { requireSession } from "@/lib/security/session";
import { createSpreadsheet, listSpreadsheetTitles, uniqueSheetTitle } from "@/lib/sheets/google";
import { sheetsFailure } from "@/lib/sheets/messages";

const fieldSchema = z.object({
  field: z.string().min(1).max(80),
  sourceIndex: z.number().int().nonnegative(),
  section: z.enum(["suppliers", "quotes_and_bills", "line_items", "bank_accounts"]),
});

const mappingSchema = z.object({
  pageIds: z.array(z.string().max(200)).max(50),
  pageTitles: z.array(z.string().max(200)).max(50),
  fields: z.array(fieldSchema).min(1).max(80),
});

function pairsReady(fields: { field: string }[]): boolean {
  return fields.some((item) => item.field === "supplier_name" || item.field === "doc_number");
}

async function resolveDestination(
  token: string,
  sub: string,
  form: FormData,
): Promise<{ spreadsheetId: string; title: string }> {
  const mode = String(form.get("destMode") ?? "merge");
  if (mode === "merge") {
    const spreadsheetId = String(form.get("destSpreadsheetId") ?? "").trim();
    if (!spreadsheetId) throw new Error("เลือกชีตปลายทางก่อน");
    return { spreadsheetId, title: String(form.get("destTitle") ?? spreadsheetId) };
  }
  const requested = String(form.get("destTitle") ?? "").trim();
  const fallbackLabel = String(form.get("sourceLabel") ?? "").trim();
  const base = requested || fallbackLabel || (brand.name ? `${brand.name} ข้อมูลจัดซื้อ` : "ข้อมูลจัดซื้อ");
  const knownRaw = String(form.get("knownTitles") ?? "[]");
  let known: string[] = [];
  try {
    known = z.array(z.string().max(200)).max(100).parse(JSON.parse(knownRaw));
  } catch {
    known = [];
  }
  const existing = await listSpreadsheetTitles(token, base);
  const title = uniqueSheetTitle(base, [...existing, ...known]);
  const created = await createSpreadsheet(token, title);
  await setUserSpreadsheetId(sub, created.spreadsheetId);
  return created;
}

export async function POST(request: Request) {
  const guard = guardRequest(request, "standard", true);
  if (guard.blocked) return guard.blocked;
  const route = "/api/import/commit";
  const session = await requireSession();
  if (!session) {
    logDone(guard.requestId, route, 401);
    return NextResponse.json({ error: "เข้าสู่ระบบด้วย Google ก่อนนำเข้า" }, { status: 401 });
  }

  try {
    const form = await request.formData();
    const kind = String(form.get("kind") ?? "");
    const mappingRaw = String(form.get("mapping") ?? "");
    const mappingParsed = mappingSchema.safeParse(JSON.parse(mappingRaw || "null"));
    if (!mappingParsed.success) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "แมปคอลัมน์ไม่ครบ" }, { status: 400 });
    }
    if (!pairsReady(mappingParsed.data.fields)) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: "ต้องมีชื่อซัพพลายเออร์หรือเลขที่ใบอย่างน้อยอย่างใดอย่างหนึ่ง" }, { status: 400 });
    }
    const mapping: CommitMapping = mappingParsed.data;
    const dest = await resolveDestination(session.accessToken, session.sub, form);

    let result: { written: number; skipped: number; failed: number };
    if (kind === "sheet") {
      const sourceSpreadsheetId = String(form.get("sourceSpreadsheetId") ?? "").trim();
      if (!sourceSpreadsheetId) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json({ error: "ไม่มีรหัสชีตต้นทาง" }, { status: 400 });
      }
      result = await commitGoogleSheetImport({
        token: session.accessToken,
        sourceSpreadsheetId,
        destSpreadsheetId: dest.spreadsheetId,
        createdBy: session.sub,
        mapping,
      });
    } else {
      const uploads = form.getAll("file").filter((item): item is File => item instanceof File);
      if (uploads.length === 0) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json({ error: "แนบไฟล์ต้นทางอีกครั้งก่อนนำเข้า" }, { status: 400 });
      }
      if (uploads.length > IMPORT_FILE_MAX) {
        logDone(guard.requestId, route, 400);
        return NextResponse.json({ error: `เลือกได้ไม่เกิน ${IMPORT_FILE_MAX} ไฟล์` }, { status: 400 });
      }
      const files: { bytes: Uint8Array; name: string }[] = [];
      for (const file of uploads) {
        if (file.size > IMPORT_FILE_BYTES_MAX) {
          logDone(guard.requestId, route, 413);
          return NextResponse.json({ error: `ไฟล์ ${file.name || "upload"} ใหญ่เกิน 8MB` }, { status: 413 });
        }
        files.push({ bytes: new Uint8Array(await file.arrayBuffer()), name: file.name || "upload" });
      }
      if (kind === "xlsx") {
        result = await commitXlsxImport({
          token: session.accessToken,
          files,
          destSpreadsheetId: dest.spreadsheetId,
          createdBy: session.sub,
          mapping,
        });
      } else if (kind === "pdf" || kind === "image") {
        result = await commitPdfOrImageImport({
          token: session.accessToken,
          files,
          destSpreadsheetId: dest.spreadsheetId,
          createdBy: session.sub,
          mapping,
        });
      } else {
        logDone(guard.requestId, route, 400);
        return NextResponse.json({ error: "ชนิดต้นทางไม่รองรับ" }, { status: 400 });
      }
    }

    await setUserSpreadsheetId(session.sub, dest.spreadsheetId);
    logDone(guard.requestId, route, 200);
    return NextResponse.json({
      ok: true,
      spreadsheetId: dest.spreadsheetId,
      title: dest.title,
      url: `https://docs.google.com/spreadsheets/d/${dest.spreadsheetId}`,
      ...result,
    });
  } catch (error) {
    if (error instanceof Error && /เลือกชีต|แมป|ต้นทาง|ไฟล์/.test(error.message)) {
      logDone(guard.requestId, route, 400);
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const failure = sheetsFailure(error);
    logDone(guard.requestId, route, failure.status);
    return NextResponse.json(
      { error: failure.error || (error instanceof Error ? error.message : "นำเข้าไม่สำเร็จ") },
      { status: failure.status },
    );
  }
}
