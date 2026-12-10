const DRIVE_REJECTED = /[\\/:*?"<>|]/g;

/** ชื่อไฟล์ PDF ใน Drive: `{เลขที่} ({คู่สัญญา}).pdf` */
export function issuedDocDrivePdfFileName(docNumber: string, partyName?: string): string {
  const number = docNumber.trim().replace(/\.pdf$/i, "");
  const stem = number || "document";
  const party = (partyName ?? "").replace(DRIVE_REJECTED, " ").replace(/\s+/g, " ").trim();
  return party ? `${stem} (${party}).pdf` : `${stem}.pdf`;
}

/** `{เลขที่}.pdf`, `{เลขที่} (คู่สัญญา).pdf` และชื่อเก่าที่ `.pdf` อยู่ก่อนวงเล็บ */
export function issuedDocDrivePdfNameMatches(fileName: string, docNumber: string): boolean {
  const number = docNumber.trim().replace(/\.pdf$/i, "");
  if (!number) return false;
  const name = fileName.trim();
  const bare = `${number}.pdf`;
  if (name === bare) return true;
  if (name.startsWith(`${number} (`) && name.toLowerCase().endsWith(".pdf")) return true;
  return name.startsWith(`${bare} (`) && name.endsWith(")");
}
