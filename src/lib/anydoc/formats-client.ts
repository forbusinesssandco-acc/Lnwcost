const ANYDOC_EXTENSIONS = new Set([
  "doc",
  "docx",
  "docm",
  "odt",
  "rtf",
  "epub",
  "pdf",
  "ppt",
  "pps",
  "pot",
  "pptx",
  "pptm",
  "ppsx",
  "ppsm",
  "odp",
  "xls",
  "xlsx",
  "xlsm",
  "xlsb",
  "ods",
  "csv",
]);

export const ANYDOC_ACCEPT =
  ".pdf,.csv,.xlsx,.xls,.xlsm,.xlsb,.ods,.doc,.docx,.docm,.odt,.rtf,.epub,.ppt,.pptx,.pptm,.pps,.ppsx,.odp,application/pdf,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function isAnydocFileName(fileName: string): boolean {
  const match = /\.([a-z0-9]+)$/i.exec(fileName.trim());
  if (!match) return false;
  return ANYDOC_EXTENSIONS.has(match[1].toLowerCase());
}