import { normalizeFlexibleDate } from "@/lib/dates";

export type SalesDocPrefix = "PO" | "PQT";

function poIsoDate(isoDate: string): string {
  return normalizeFlexibleDate(isoDate);
}

/** PO691120-01 / PQT691120-01 — prefix, Buddhist YY, MMDD, daily sequence. */
export function formatDocNumber(prefix: SalesDocPrefix, isoDate: string, sequence: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(poIsoDate(isoDate));
  if (!match) return "";
  const be = String((Number(match[1]) + 543) % 100).padStart(2, "0");
  const seq = String(Math.max(0, Math.floor(sequence))).padStart(2, "0");
  return `${prefix}${be}${match[2]}${match[3]}-${seq}`;
}

/** PO691120-01 */
export function formatPoNumber(isoDate: string, sequence: number): string {
  return formatDocNumber("PO", isoDate, sequence);
}

/** PQT691120-01 — same date rule as PO */
export function formatQtNumber(isoDate: string, sequence: number): string {
  return formatDocNumber("PQT", isoDate, sequence);
}

function christianYyMmDd(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(poIsoDate(isoDate));
  if (!match) return "";
  return `${match[1].slice(-2)}${match[2]}${match[3]}`;
}

/** Prefixes that count toward the daily sequence for this prefix and date. */
function sequenceHeads(prefix: SalesDocPrefix, isoDate: string): string[] {
  const date = poIsoDate(isoDate);
  const canonical = formatDocNumber(prefix, date, 1).replace(/-\d{2}$/, "");
  const heads = [`${canonical}-`];
  if (prefix === "PQT") {
    const dashed = christianYyMmDd(date);
    if (dashed) heads.push(`PQT-${dashed}-`);
    const legacyQt = formatDocNumber("PQT", date, 1).replace(/^PQT/, "QT").replace(/-\d{2}$/, "");
    if (legacyQt.startsWith("QT")) heads.push(`${legacyQt}-`);
  }
  return heads;
}

function parseSequenceSuffix(number: string, head: string): number | null {
  const trimmed = number.trim();
  if (!trimmed.startsWith(head)) return null;
  const suffix = trimmed.slice(head.length);
  if (!/^\d+$/.test(suffix)) return null;
  return Number(suffix);
}

/** Next sequence for that document date (includes legacy PQT-YYMMDD- and QT… on the same day). */
export function nextDocSequence(prefix: SalesDocPrefix, numbers: string[], isoDate: string): number {
  const heads = sequenceHeads(prefix, isoDate);
  if (heads.length === 0) return 1;
  let max = 0;
  for (const number of numbers) {
    for (const head of heads) {
      const seq = parseSequenceSuffix(number, head);
      if (seq != null) max = Math.max(max, seq);
    }
  }
  return max + 1;
}

export function nextPoSequence(numbers: string[], isoDate: string): number {
  return nextDocSequence("PO", numbers, isoDate);
}

export function nextQtSequence(numbers: string[], isoDate: string): number {
  return nextDocSequence("PQT", numbers, isoDate);
}