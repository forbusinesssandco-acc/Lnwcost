import type { Extraction } from "@/lib/ai/provider";

/**
 * Future AI features stay behind this seam and must not import the pricing engine.
 * Pricing remains deterministic TypeScript. Each method requires its own consent switch.
 */
export interface ProcurementAi {
  extractBillImage(input: { bytes: Uint8Array; mediaType: string }): Promise<Extraction>;
  suggestItemMatches(input: {
    lines: { name: string; unit: string }[];
    catalog: { name: string; unit: string }[];
  }): Promise<{ lineName: string; suggestion: string; confidence: number }[]>;
}

export interface FutureAiCapabilities {
  summarizeProcurement?: (input: { docIds: string[] }) => Promise<string>;
  readProcurementEmail?: (input: { subject: string; text: string }) => Promise<{ summary: string }>;
  purchaseInsights?: (input: { matchKey: string }) => Promise<{ note: string }>;
  priceTrends?: (input: { matchKey: string }) => Promise<{ note: string }>;
}
