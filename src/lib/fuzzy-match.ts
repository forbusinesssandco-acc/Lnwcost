export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/[."'`’]/g, "").replace(/\s+/g, "");
}

function bigrams(value: string): string[] {
  const chars = [...value];
  if (chars.length < 2) return chars;
  const grams: string[] = [];
  for (let index = 0; index < chars.length - 1; index += 1) {
    grams.push(`${chars[index]}${chars[index + 1]}`);
  }
  return grams;
}

export function nameSimilarity(left: string, right: string): number {
  const a = normalizeName(left);
  const b = normalizeName(right);
  if (a === b) return a.length === 0 ? 0 : 1;
  if (!a || !b) return 0;

  const leftGrams = bigrams(a);
  const rightGrams = bigrams(b);
  const counts = new Map<string, number>();
  for (const gram of leftGrams) counts.set(gram, (counts.get(gram) ?? 0) + 1);

  let overlap = 0;
  for (const gram of rightGrams) {
    const count = counts.get(gram) ?? 0;
    if (count > 0) {
      overlap += 1;
      counts.set(gram, count - 1);
    }
  }

  return (2 * overlap) / (leftGrams.length + rightGrams.length);
}

function digitTokens(name: string): string[] {
  return name.match(/\d+(?:\.\d+)?/g) ?? [];
}

export function namesComparable(left: string, right: string): boolean {
  const leftDigits = digitTokens(left);
  const rightDigits = digitTokens(right);
  if (leftDigits.length > 0 && rightDigits.length > 0 && leftDigits.join(",") !== rightDigits.join(",")) {
    return false;
  }
  return nameSimilarity(left, right) >= 0.9;
}

export function matchKey(name: string, standardUnit: string, sku = ""): string {
  const code = normalizeName(sku);
  if (code) return `sku:${code}|${standardUnit}`;
  return `${normalizeName(name)}|${standardUnit}`;
}
