export type ThaiBankAccountFormatKind = "standard10" | "gsb12" | "baac12" | "ghb12";

const GROUPS: Record<ThaiBankAccountFormatKind, number[]> = {
  standard10: [3, 1, 5, 1],
  gsb12: [2, 4, 4, 2],
  baac12: [3, 1, 5, 3],
  ghb12: [3, 2, 6, 1],
};

export function thaiBankAccountFormatKind(bankCode: string | undefined): ThaiBankAccountFormatKind {
  switch (bankCode) {
    case "GSB":
      return "gsb12";
    case "BAAC":
      return "baac12";
    case "GHB":
      return "ghb12";
    default:
      return "standard10";
  }
}

export function thaiBankAccountMaxDigits(kind: ThaiBankAccountFormatKind): number {
  return GROUPS[kind].reduce((sum, group) => sum + group, 0);
}

export function stripThaiBankAccountDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function formatByGroups(digits: string, groups: number[]): string {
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

export function formatThaiBankAccountDigits(
  digits: string,
  kind: ThaiBankAccountFormatKind,
): string {
  return formatByGroups(stripThaiBankAccountDigits(digits), GROUPS[kind]);
}

export function formatThaiBankAccountInput(raw: string, kind: ThaiBankAccountFormatKind): string {
  return formatThaiBankAccountDigits(raw, kind);
}

export function validateThaiBankAccountDigits(
  digits: string,
  kind: ThaiBankAccountFormatKind,
): string | null {
  const d = stripThaiBankAccountDigits(digits);
  if (!d) return null;
  const max = thaiBankAccountMaxDigits(kind);
  if (d.length !== max) {
    return `เลขบัญชีต้องมี ${max} หลัก`;
  }
  return null;
}