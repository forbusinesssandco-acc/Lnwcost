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

/** เลขที่เอกสารที่ระบบออก (ไม่รวมเลข QT… ของซัพพลายเออร์ในโฟลเดอร์ชนิด) */
export function isLnwcostIssuedDocNumberStem(stem: string): boolean {
  const n = stem.trim();
  if (!n) return false;
  return (
    /^PO\d{6}-\d{2}$/i.test(n) ||
    /^PQT\d{6}-\d{2}$/i.test(n) ||
    /^PQT-\d{6}-\d+$/i.test(n) ||
    /^QT\d{6}-\d{2}$/i.test(n) ||
    /^(IN|DN|IV|BN|RF)-\d{6}-\d+$/i.test(n)
  );
}

function acceptIssuedStem(stem: string): string {
  const trimmed = stem.trim();
  return isLnwcostIssuedDocNumberStem(trimmed) ? trimmed : "";
}

/** ดึงเลขที่เอกสารจากชื่อไฟล์ PDF ที่บันทึกใน Drive */
export function issuedDocNumberFromDrivePdfFileName(fileName: string): string {
  const name = fileName.trim();
  if (/^ใบเสนอราคา/i.test(name)) return "";
  const legacy = /^(.+?)\.pdf\s+\([^)]+\)$/i.exec(name);
  if (legacy?.[1]) return acceptIssuedStem(legacy[1]);
  if (!name.toLowerCase().endsWith(".pdf")) return "";
  const withParty = /^(.+?)\s+\([^)]+\)\.pdf$/i.exec(name);
  if (withParty?.[1]) return acceptIssuedStem(withParty[1]);
  const bare = /^(.+?)\.pdf$/i.exec(name);
  return acceptIssuedStem(bare?.[1] ?? "");
}

/** PDF ในโฟลเดอร์ชนิดที่ไม่ใช่ไฟล์เอกสารออกของระบบ (เช่น ใบเสนอราคาซัพพลายเออร์ที่คัดลอกตอนสั่งซื้อ) */
export function isIssuedKindAttachmentPdf(fileName: string): boolean {
  const name = fileName.trim();
  if (!name.toLowerCase().endsWith(".pdf")) return false;
  return !issuedDocNumberFromDrivePdfFileName(name);
}

export function attachmentFileMatchesQuoteRef(fileName: string, quoteRef: string): boolean {
  const ref = quoteRef.trim();
  if (!ref) return false;
  const name = fileName.trim();
  if (name.includes(ref)) return true;
  const compactRef = ref.replace(/[\s-]/g, "");
  if (compactRef.length < 6) return false;
  return name.replace(/[\s_-]/g, "").includes(compactRef);
}
