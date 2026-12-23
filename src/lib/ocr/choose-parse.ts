import { parseProcurementMarkdown, type ProcurementMeta } from "@/lib/parse/procurement-markdown";
import { moneyAmount } from "@/lib/ocr/extraction-quality";
import type { DraftLine, DraftPayment } from "@/types/procurement";

export type ProcurementParse = ReturnType<typeof parseProcurementMarkdown>;

function pricedLines(parsed: ProcurementParse) {
  return parsed.lines.filter(
    (line) => line.name.trim().length >= 2 && moneyAmount(line.amount) > 0 && !/^THB$/i.test(line.amount.trim()),
  );
}

function scoreParse(parsed: ProcurementParse): number {
  const priced = pricedLines(parsed);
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

function mergeMeta(primary: ProcurementMeta, secondary: ProcurementMeta, lines: DraftLine[]): ProcurementMeta {
  const meta: ProcurementMeta = { ...primary };
  for (const key of Object.keys(secondary) as (keyof ProcurementMeta)[]) {
    const value = secondary[key];
    const current = meta[key];
    if (key === "sellerListedOffices") {
      const next = secondary.sellerListedOffices;
      if ((meta.sellerListedOffices?.length ?? 0) < 2 && (next?.length ?? 0) > 1) {
        meta.sellerListedOffices = next;
      }
      continue;
    }
    if (typeof value !== "string" || typeof current !== "string") continue;
    if (value.trim() && (current.trim() === "" || current === "0")) {
      (meta[key] as string) = value;
    }
  }
  const sum = lines.reduce((total, line) => total + moneyAmount(line.amount), 0);
  if (sum > 0) {
    const primaryErr = Math.abs(sum - moneyAmount(meta.statedTotal));
    const secondaryErr = Math.abs(sum - moneyAmount(secondary.statedTotal));
    if (secondary.statedTotal.trim() && secondaryErr < primaryErr) meta.statedTotal = secondary.statedTotal;
  }
  if (meta.docType === "bill" && secondary.docType === "quote") meta.docType = "quote";
  return meta;
}

function withFallback(primary: ProcurementParse, secondary: ProcurementParse): ProcurementParse {
  const payments: DraftPayment[] = primary.payments.length > 0 ? primary.payments : secondary.payments;
  const lines: DraftLine[] = primary.lines;
  return { ...primary, lines, payments, meta: mergeMeta(primary.meta, secondary.meta, lines) };
}

/** Prefer the parse that matches a file-style table, and keep header fields from the other read. */
export function chooseProcurementParse(text: string, layoutMarkdown: string): ProcurementParse {
  const plain = parseProcurementMarkdown(text);
  const layout = layoutMarkdown.trim() ? parseProcurementMarkdown(layoutMarkdown) : null;
  if (!layout) return plain;
  return preferProcurementParse(plain, layout);
}

/** Pick priced lines from the stronger read; fill empty header fields from the other. */
export function preferProcurementParse(primary: ProcurementParse, secondary: ProcurementParse): ProcurementParse {
  const primaryPriced = pricedLines(primary);
  const secondaryPriced = pricedLines(secondary);
  if (primaryPriced.length === 0 && secondaryPriced.length === 0) {
    return scoreParse(secondary) >= scoreParse(primary)
      ? withFallback(secondary, primary)
      : withFallback(primary, secondary);
  }
  if (primaryPriced.length === 0) return withFallback(secondary, primary);
  if (secondaryPriced.length === 0) return withFallback(primary, secondary);
  if (scoreParse(secondary) >= scoreParse(primary)) return withFallback(secondary, primary);
  return withFallback(primary, secondary);
}
