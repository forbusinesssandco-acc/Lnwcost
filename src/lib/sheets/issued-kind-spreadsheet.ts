/** เลือกชีตชนิดเอกสารจากรหัสที่จำไว้ แล้วจึงเครื่องหมายไฟล์ — null คือต้องสร้างใหม่ */
export function chooseIssuedKindSpreadsheetId(input: {
  preferredId?: string | null;
  preferredLive: boolean;
  markedId?: string | null;
}): string | null {
  const preferred = input.preferredId?.trim() ?? "";
  if (preferred && input.preferredLive) return preferred;
  const marked = input.markedId?.trim() ?? "";
  return marked || null;
}
