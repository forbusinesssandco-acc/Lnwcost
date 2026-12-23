/** Group pdfjs text items into lines sorted top-to-bottom, left-to-right. */
export type PdfTextItem = {
  str: string;
  transform?: number[];
};

const LINE_Y_TOLERANCE = 3;

export function layoutTextFromPdfItems(items: PdfTextItem[]): string {
  const tokens = items
    .filter((item) => item.str.trim().length > 0)
    .map((item) => ({
      str: item.str,
      x: item.transform?.[4] ?? 0,
      y: item.transform?.[5] ?? 0,
    }));
  tokens.sort((a, b) => {
    const dy = b.y - a.y;
    if (Math.abs(dy) > LINE_Y_TOLERANCE) return dy;
    return a.x - b.x;
  });
  const lines: string[] = [];
  let current: string[] = [];
  let lastY: number | null = null;
  for (const token of tokens) {
    const y = Math.round(token.y);
    if (lastY !== null && Math.abs(y - lastY) > LINE_Y_TOLERANCE) {
      if (current.length) lines.push(current.join("").replace(/\s+/g, " ").trim());
      current = [];
    }
    current.push(token.str);
    lastY = y;
  }
  if (current.length) lines.push(current.join("").replace(/\s+/g, " ").trim());
  return lines.filter(Boolean).join("\n");
}