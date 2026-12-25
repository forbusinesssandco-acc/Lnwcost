import type { Extraction } from "@/lib/ai/provider";
import type { DraftDocument } from "@/types/procurement";
import { draftHasIssuableLines } from "@/lib/quote-data-key";

export function moneyAmount(value: string | undefined): number {
  const amount = Number.parseFloat((value ?? "").replace(/,/g, ""));
  return Number.isFinite(amount) ? amount : 0;
}

function totalsAgree(sum: number, total: number): boolean {
  const diff = Math.abs(sum - total);
  if (diff <= Math.max(1, total * 0.005)) return true;
  const ratio = sum / total;
  if (ratio > 0.9 && ratio < 0.97) return true;
  if (ratio > 1 && ratio < 1.08) return true;
  return false;
}

type VisionGateLine = { name: string; amount: string; freeQuantity?: string };

export type VisionGateRead = {
  lines: VisionGateLine[];
  statedTotal?: string | null;
  supplierName?: string;
  docNumber?: string;
};

/**
 * Google Vision runs only when the first read cannot be trusted:
 * nothing recovered, too few priced lines, or the lines disagree with the printed total.
 * A priced list with no printed total stays on the first read.
 */
export function needsVisionRead(input: VisionGateRead | null | undefined): boolean {
  if (!input) return true;
  const named = input.lines.filter((line) => line.name.trim().length >= 2);
  if (named.length === 0) return true;
  const unresolved = named.filter((line) => moneyAmount(line.amount) <= 0 && moneyAmount(line.freeQuantity) <= 0);
  if (unresolved.length / named.length > 0.25) return true;
  const total = moneyAmount(input.statedTotal ?? "");
  if (total <= 0) return false;
  const sum = named.reduce((totalSum, line) => totalSum + moneyAmount(line.amount), 0);
  return !totalsAgree(sum, total);
}

export function readScore(read: VisionGateRead): number {
  const priced = read.lines.filter((line) => line.name.trim().length >= 2 && moneyAmount(line.amount) > 0);
  let score = priced.length * 10;
  const total = moneyAmount(read.statedTotal ?? "");
  if (total > 0 && priced.length > 0) {
    const sum = priced.reduce((totalSum, line) => totalSum + moneyAmount(line.amount), 0);
    const error = Math.abs(sum - total) / total;
    if (error <= 0.01) score += 50;
    else if (error <= 0.08) score += 25;
    else score -= 20;
  }
  if ((read.supplierName ?? "").trim()) score += 4;
  if ((read.docNumber ?? "").trim()) score += 4;
  return score;
}

export function extractionScore(extraction: Pick<Extraction, "supplierName" | "docNumber" | "statedTotal" | "lines">): number {
  return readScore(extraction);
}

/** True when the first read is trustworthy, so Google Vision stays unused. */
export function extractionIsClear(extraction: Pick<Extraction, "statedTotal" | "lines">): boolean {
  return !needsVisionRead(extraction);
}

/** Paddle/Tesseract image read is done when priced lines match the printed total (if any). */
export function imageCaptureReadTrusted(draft: DraftDocument): boolean {
  if (!draftHasIssuableLines(draft)) return false;
  return !needsVisionRead({
    lines: draft.lines,
    statedTotal: draft.statedTotal,
    supplierName: draft.supplierName,
    docNumber: draft.docNumber,
  });
}

export function preferExtraction(current: Extraction | null, next: Extraction | null): Extraction | null {
  if (!current) return next;
  if (!next) return current;
  return extractionScore(next) > extractionScore(current) ? next : current;
}
