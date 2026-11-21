function splitNumber(value: string): { sign: string; whole: string; fraction: string } {
  const trimmed = value.trim();
  const sign = trimmed.startsWith("-") ? "-" : "";
  const unsigned = sign ? trimmed.slice(1) : trimmed;
  const [whole = "0", fraction = ""] = unsigned.split(".");
  return { sign, whole: whole.replace(/[^\d]/g, "") || "0", fraction };
}

export function formatBaht(value: string): string {
  const { sign, whole, fraction } = splitNumber(value);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}${grouped}.${fraction.padEnd(2, "0").slice(0, 2)}`;
}

export function formatUnitPrice(value: string): string {
  const { sign, whole, fraction } = splitNumber(value);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}${grouped}.${fraction.padEnd(4, "0").slice(0, 4)}`;
}

export function formatQty(value: string): string {
  const parsed = value.trim();
  if (!parsed) return "0";
  return parsed;
}
