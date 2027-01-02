import { issuedDocDrivePdfFileName } from "@/lib/po/drive-pdf-name";
import { issuedDocPdfFile } from "@/lib/po/issued-doc-pdf-file";
import { pushCompaniesToSheet } from "@/lib/sheets/push-companies";
import { pushIssuedDocToSheet } from "@/lib/sheets/push-issued-doc";
import type { IssuedDocSheetInput } from "@/lib/sheets/build-issued-doc";
import type { CompanyRecord } from "@/lib/companies/store";
import { ensureCompaniesWithSheet } from "@/lib/sheets/pull-companies";
import { activeCompanyAccount } from "@/lib/companies/account-db";

export async function uploadIssuedDocPdfToDrive(
  bytes: Uint8Array,
  fileName: string,
  folderId: string,
): Promise<{ ok: true; id: string; url: string } | { ok: false; id?: string; error: string }> {
  const body = new FormData();
  body.set("file", issuedDocPdfFile(bytes, fileName));
  if (folderId) body.set("folderId", folderId);
  const response = await fetch("/api/drive/upload", { method: "POST", body });
  const data = (await response.json()) as { id?: string; url?: string; error?: string };
  if (!response.ok || !data.id) {
    return { ok: false, error: data.error ?? "เก็บไฟล์ใน Drive ไม่ได้" };
  }
  const url = data.url?.trim() ?? "";
  if (!url) {
    return { ok: false, id: data.id, error: "บันทึกชีตไม่สำเร็จ: ไม่มีลิงก์ไฟล์หลังอัปโหลด Drive" };
  }
  return { ok: true, id: data.id, url };
}

export async function pushIssuedDocSheetFromEditor(
  spreadsheetId: string,
  document: IssuedDocSheetInput,
  accountId: string,
  signedIn: boolean,
  kindTarget?: { once?: boolean; sheetId?: string },
): Promise<{ ok: boolean; error?: string; kindError?: string }> {
  if (!spreadsheetId) return { ok: false, error: "ยังไม่ได้เชื่อมชีต" };
  const accountChanged = () => !accountId || activeCompanyAccount() !== accountId;
  if (accountChanged()) return { ok: false, error: "บัญชีเปลี่ยนระหว่างบันทึกเอกสาร" };
  const rows = await ensureCompaniesWithSheet(spreadsheetId, signedIn);
  if (accountChanged()) return { ok: false, error: "บัญชีเปลี่ยนระหว่างบันทึกเอกสาร" };
  await pushCompaniesToSheet(spreadsheetId, rows, { replace: true });
  if (accountChanged()) return { ok: false, error: "บัญชีเปลี่ยนระหว่างบันทึกเอกสาร" };
  return pushIssuedDocToSheet(spreadsheetId, document, {
    accountId,
    kindSheetId: kindTarget?.sheetId,
    kindSheetOnce: kindTarget?.once,
  });
}

async function rollbackPdf(id: string, accountId: string, error: string) {
  let confirmed = false;
  if (activeCompanyAccount() === accountId) {
    try {
      const response = await fetch("/api/drive/file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileIds: [id] }),
      });
      const data = await response.json();
      confirmed = response.ok && Array.isArray(data.trashed) && data.trashed.includes(id);
    } catch {
      // A lost response cannot confirm whether Drive moved the file.
    }
  }
  const status = confirmed ? "ย้าย PDF ไปถังขยะแล้ว" : "ยืนยันการย้าย PDF ไปถังขยะไม่ได้ กรุณาตรวจสอบใน Drive";
  return { ok: false, error: `${error} · ${status}` };
}

export async function persistIssuedDocPdfAndSheet(options: {
  bytes: Uint8Array;
  docNumber: string;
  sellerName: string;
  folderId: string;
  spreadsheetId: string;
  document: IssuedDocSheetInput;
  accountId: string;
  signedIn: boolean;
  kindTarget?: { once?: boolean; sheetId?: string };
  onSheetProgress?: () => void;
}): Promise<{ ok: boolean; error?: string; kindError?: string; drive?: { id: string; url: string } }> {
  if (!options.accountId || activeCompanyAccount() !== options.accountId) {
    return { ok: false, error: "บัญชีเปลี่ยนระหว่างบันทึกเอกสาร" };
  }
  const uploaded = await uploadIssuedDocPdfToDrive(
    options.bytes,
    issuedDocDrivePdfFileName(options.docNumber, options.sellerName),
    options.folderId,
  );
  if (!uploaded.ok) {
    if (uploaded.id) return rollbackPdf(uploaded.id, options.accountId, uploaded.error);
    return { ok: false, error: uploaded.error };
  }
  options.onSheetProgress?.();
  try {
    const sheet = await pushIssuedDocSheetFromEditor(
      options.spreadsheetId,
      { ...options.document, driveUrl: uploaded.url },
      options.accountId,
      options.signedIn,
      options.kindTarget,
    );
    if (!sheet.ok) {
      return rollbackPdf(uploaded.id, options.accountId, `บันทึกชีตไม่สำเร็จ · ${sheet.error ?? "ข้อมูลไม่ครบ"}`);
    }
    return { ok: true, kindError: sheet.kindError, drive: { id: uploaded.id, url: uploaded.url } };
  } catch {
    return { ok: false, error: "ยืนยันผลการบันทึกชีตไม่ได้ เก็บ PDF ไว้ใน Drive แล้ว กรุณาตรวจสอบชีตหลักก่อนบันทึกอีกครั้ง" };
  }
}

export type { CompanyRecord };
