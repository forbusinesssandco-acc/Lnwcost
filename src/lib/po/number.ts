/** PO691120-01 — PO, two-digit Buddhist year, month, day, daily sequence. */
export function formatPoNumber(isoDate: string, sequence: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return "";
  const be = String((Number(match[1]) + 543) % 100).padStart(2, "0");
  const seq = String(Math.max(0, Math.floor(sequence))).padStart(2, "0");
  return `PO${be}${match[2]}${match[3]}-${seq}`;
}

/** Next sequence is one higher than any number already used that day, including a typed one. */
export function nextPoSequence(numbers: string[], isoDate: string): number {
  const head = formatPoNumber(isoDate, 1).replace(/\d+$/, "");
  if (!head) return 1;
  let max = 0;
  for (const number of numbers) {
    if (!number.startsWith(head)) continue;
    const suffix = number.slice(head.length);
    if (!/^\d+$/.test(suffix)) continue;
    max = Math.max(max, Number(suffix));
  }
  return max + 1;
}
