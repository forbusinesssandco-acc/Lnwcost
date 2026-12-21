import { fetchGoogle, GOOGLE_MEDIA_TIMEOUT_MS } from "@/lib/google-http";
import type { PlacedWord } from "@/lib/ocr/vision-layout";

export class VisionNotConfiguredError extends Error {
  constructor() {
    super("vision_not_configured");
  }
}

type VisionVertex = { x?: number; y?: number };
type VisionSymbol = { text?: string; property?: { detectedBreak?: { type?: string } } };
type VisionWord = { boundingBox?: { vertices?: VisionVertex[] }; symbols?: VisionSymbol[] };
type VisionAnnotation = {
  text?: string;
  pages?: { blocks?: { paragraphs?: { words?: VisionWord[] }[] }[] }[];
};

const SPACE_BREAKS = new Set(["SPACE", "SURE_SPACE", "EOL_SURE_SPACE"]);

function symbolText(symbols: VisionSymbol[] | undefined): string {
  let text = "";
  for (const symbol of symbols ?? []) {
    text += symbol.text ?? "";
    const type = symbol.property?.detectedBreak?.type;
    if (type && SPACE_BREAKS.has(type)) text += " ";
  }
  return text.replace(/\s+/g, " ").trim();
}

function bounds(vertices: VisionVertex[] | undefined): Omit<PlacedWord, "text"> | null {
  if (!vertices || vertices.length === 0) return null;
  const xs = vertices.map((vertex) => vertex.x ?? 0);
  const ys = vertices.map((vertex) => vertex.y ?? 0);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  if (maxX <= minX || maxY <= minY) return null;
  return { minX, maxX, minY, maxY };
}

export function placedWordsFromAnnotation(annotation: VisionAnnotation | undefined): PlacedWord[] {
  const words: PlacedWord[] = [];
  for (const page of annotation?.pages ?? []) {
    for (const block of page.blocks ?? []) {
      for (const paragraph of block.paragraphs ?? []) {
        for (const word of paragraph.words ?? []) {
          const text = symbolText(word.symbols);
          const box = bounds(word.boundingBox?.vertices);
          if (!text || !box) continue;
          words.push({ text, ...box });
        }
      }
    }
  }
  const maxEdge = words.reduce((edge, word) => Math.max(edge, word.maxX, word.maxY), 0);
  if (maxEdge > 0 && maxEdge <= 1.5) {
    return words.map((word) => ({
      text: word.text,
      minX: word.minX * 1000,
      maxX: word.maxX * 1000,
      minY: word.minY * 1000,
      maxY: word.maxY * 1000,
    }));
  }
  return words;
}

export type VisionDocumentRead = { text: string; words: PlacedWord[] };

export async function visionDocumentRead(imageBytes: Uint8Array): Promise<VisionDocumentRead> {
  const key = process.env.GOOGLE_VISION_API_KEY?.trim();
  if (!key) throw new VisionNotConfiguredError();
  let response: Response;
  try {
    response = await fetchGoogle(
      `https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requests: [
            {
              image: { content: Buffer.from(imageBytes).toString("base64") },
              imageContext: { languageHints: ["th", "en"] },
              features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
            },
          ],
        }),
      },
      GOOGLE_MEDIA_TIMEOUT_MS,
    );
  } catch {
    throw new Error("vision_failed");
  }
  const data = (await response.json().catch(() => ({}))) as {
    error?: { message?: string };
    responses?: { fullTextAnnotation?: VisionAnnotation; error?: { message?: string } }[];
  };
  if (!response.ok) {
    throw new Error(data.error?.message ?? "vision_failed");
  }
  const block = data.responses?.[0];
  if (block?.error?.message) throw new Error(block.error.message);
  const annotation = block?.fullTextAnnotation;
  return {
    text: annotation?.text?.trim() ?? "",
    words: placedWordsFromAnnotation(annotation),
  };
}

export async function visionDocumentText(imageBytes: Uint8Array): Promise<string> {
  const read = await visionDocumentRead(imageBytes);
  return read.text;
}
