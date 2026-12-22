export type MarkedFolderRow = { id: string; name: string; kind?: string };

/** รหัสโฟลเดอร์ก่อน — จากนั้น lnwcostKind ชื่อเริ่มต้นของระบบเป็นทางเลือกสุดท้าย */
export function resolveMarkedFolderId(
  folders: readonly MarkedFolderRow[],
  kind: string,
  rememberedId?: string | null,
  defaultTitle?: string,
): string {
  const remembered = rememberedId?.trim() ?? "";
  if (remembered && folders.some((row) => row.id === remembered)) return remembered;
  const mark = kind.trim();
  if (mark) {
    const byKind = folders.find((row) => row.kind === mark);
    if (byKind) return byKind.id;
  }
  const title = defaultTitle?.trim();
  if (title) {
    const byName = folders.find((row) => row.name === title);
    if (byName) return byName.id;
  }
  return "";
}