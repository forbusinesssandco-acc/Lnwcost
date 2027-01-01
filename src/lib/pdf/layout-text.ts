import { layoutTextFromPdfItems } from "@/lib/pdf/text-layout";
import { PDF_LAYOUT_PAGES_MAX } from "@/lib/resource-limits";

/** Server-side PDF text layer (position-aware). */
export async function pdfLayoutPlainText(bytes: Uint8Array): Promise<string> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await getDocument({ data: bytes.slice(), useSystemFonts: true }).promise;
  const pages: string[] = [];
  const lastPage = Math.min(doc.numPages, PDF_LAYOUT_PAGES_MAX);
  for (let pageNumber = 1; pageNumber <= lastPage; pageNumber += 1) {
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(layoutTextFromPdfItems(content.items as { str: string; transform?: number[] }[]));
  }
  return pages.join("\n\n");
}