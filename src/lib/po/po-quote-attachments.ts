import { safeGoogleHref } from "@/lib/google-external-links";

/** ไฟล์แนบใบสั่งซื้อจาก Drive — เฉพาะที่ผูกเลข PO ตอนย้ายไฟล์ (ไม่เดาจากเลขอ้างอิงในฟอร์ม) */
export type PoQuoteAttachmentPdf = {
  id: string;
  name: string;
  url: string;
  attachedPo?: string;
};

export type PoWithQuoteAttachments = {
  kind: string;
  number: string;
  driveFileId: string;
  attachments?: { driveFileId: string; name: string; driveUrl: string }[];
};

export function attachPoQuotePdfs<T extends PoWithQuoteAttachments>(
  documents: T[],
  folderPdfs: PoQuoteAttachmentPdf[],
  issuedDriveFileIds: ReadonlySet<string>,
  isAttachmentPdf: (fileName: string) => boolean,
): Array<T & Pick<PoWithQuoteAttachments, "attachments">> {
  const byPoNumber = new Map<string, PoQuoteAttachmentPdf[]>();
  for (const file of folderPdfs) {
    if (issuedDriveFileIds.has(file.id) || !isAttachmentPdf(file.name)) continue;
    const poNumber = file.attachedPo?.trim() ?? "";
    if (!poNumber) continue;
    const bucket = byPoNumber.get(poNumber) ?? [];
    bucket.push(file);
    byPoNumber.set(poNumber, bucket);
  }
  if (byPoNumber.size === 0) return documents;
  return documents.map((row) => {
    if (row.kind !== "po") return row;
    const files = byPoNumber.get(row.number.trim());
    if (!files?.length) return row;
    return {
      ...row,
      attachments: files.map((file) => ({
        driveFileId: file.id,
        name: file.name,
        driveUrl: safeGoogleHref(file.url) ?? `https://drive.google.com/file/d/${file.id}/view`,
      })),
    };
  });
}