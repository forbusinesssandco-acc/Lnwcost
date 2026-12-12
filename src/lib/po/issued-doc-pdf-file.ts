export function issuedDocPdfFile(bytes: Uint8Array, fileName: string): File {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy], fileName, { type: "application/pdf" });
}