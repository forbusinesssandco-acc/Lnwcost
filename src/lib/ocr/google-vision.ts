export class VisionNotConfiguredError extends Error {
  constructor() {
    super("vision_not_configured");
  }
}

export async function visionDocumentText(imageBytes: Uint8Array): Promise<string> {
  const key = process.env.GOOGLE_VISION_API_KEY?.trim();
  if (!key) throw new VisionNotConfiguredError();
  const response = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(key)}`, {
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
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: { message?: string };
    responses?: { fullTextAnnotation?: { text?: string }; error?: { message?: string } }[];
  };
  if (!response.ok) {
    throw new Error(data.error?.message ?? "vision_failed");
  }
  const block = data.responses?.[0];
  if (block?.error?.message) throw new Error(block.error.message);
  return block?.fullTextAnnotation?.text?.trim() ?? "";
}