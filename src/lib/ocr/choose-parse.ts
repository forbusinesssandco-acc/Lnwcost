import { parseProcurementMarkdown, type ProcurementMeta } from "@/lib/parse/procurement-markdown";
import { moneyAmount } from "@/lib/ocr/extraction-quality";
import type { DraftLine, DraftPayment } from "@/types/procurement";

export type ProcurementParse = ReturnType<typeof parseProcurementMarkdown>;

function scoreParse(parsed: ProcurementParse): number {
  const priced = parsed.lines.filter((line) => line.name.trim().length >= 2 && moneyAmount(line.amount) > 0);
  let score = priced.length * 10;
  const total = moneyAmount(parsed.meta.statedTotal);
  if (total > 0 && priced.length > 0) {
    const sum = priced.reduce((totalSum, line) => totalSum + moneyAmount(line.amount), 0);
    const error = Math.abs(sum - total) / total;
    if (error <= 0.01) score += 50;
    else if (error <= 0.08) score += 25;
    else score -= 20;
  }
  if (parsed.meta.supplierName.trim()) score += 4;
  if (parsed.meta.docNumber.trim()) score += 4;
  return score;
}

function mergeMeta(primary: ProcurementMeta, secondary: ProcurementMeta): ProcurementMeta {
  const meta: ProcurementMeta = { ...primary };
  for (const key of Object.keys(secondary) as (keyof ProcurementMeta)[]) {
    const value = secondary[key];
    const current = meta[key];
    if (typeof value !== "string" || typeof current !== "string") continue;
    if (value.trim() && (current.trim() === "" || current === "0")) {
      (meta[key] as string) = value;
    }
  }
  if (meta.docType === "bill" && secondary.docType === "quote") meta.docType = "quote";
  return meta;
}

function withFallback(primary: ProcurementParse, secondary: ProcurementParse): ProcurementParse {
  const payments: DraftPayment[] = primary.payments.length > 0 ? primary.payments : secondary.payments;
  const lines: DraftLine[] = primary.lines;
  return { ...primary, lines, payments, meta: mergeMeta(primary.meta, secondary.meta) };
}

/** Prefer the parse that matches a file-style table, and keep header fields from the other read. */
export function chooseProcurementParse(text: string, layoutMarkdown: string): ProcurementParse {
  const plain = parseProcurementMarkdown(text);
  const layout = layoutMarkdown.trim() ? parseProcurementMarkdown(layoutMarkdown) : null;
  if (!layout || layout.lines.length === 0) return plain;
  if (plain.lines.length === 0) return withFallback(layout, plain);
  const layoutScore = scoreParse(layout);
  const plainScore = scoreParse(plain);
  if (layoutScore >= plainScore) return withFallback(layout, plain);
  return withFallback(plain, layout);
}
