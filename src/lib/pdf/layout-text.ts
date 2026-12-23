import { layoutTextFromPdfItems } from "@/lib/pdf/text-layout";

/** Server-side PDF text layer (position-aware). */
export async function pdfLayoutPlainText(bytes: Uint8Array): Promise<string> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await getDocument({ data: bytes.slice(), useSystemFonts: true }).promise;
  const pages: string[] = [];
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(layoutTextFromPdfItems(content.items as { str: string; transform?: number[] }[]));
  }
  return pages.join("\n\n");
}