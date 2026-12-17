const TAX_ID_GROUPS = [1, 4, 5, 2, 1] as const;

export function thaiTaxIdDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function formatDigitsByGroups(digits: string, groups: readonly number[]): string {
  const max = groups.reduce((sum, group) => sum + group, 0);
  const d = digits.slice(0, max);
  const parts: string[] = [];
  let index = 0;
  for (const size of groups) {
    if (index >= d.length) break;
    parts.push(d.slice(index, index + size));
    index += size;
  }
  return parts.join("-");
}

/** Thai tax ID (juristic / personal): X-XXXX-XXXXX-XX-X */
export function formatThaiTaxId(value: string): string {
  return formatDigitsByGroups(thaiTaxIdDigits(value), TAX_ID_GROUPS);
}