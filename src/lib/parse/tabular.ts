import type { DraftLine } from "@/types/procurement";

export interface TabularParse {
  lines: DraftLine[];
  warnings: string[];
}

type ColumnRole = "name" | "qty" | "unit" | "amount" | "price" | "free";

function roleOf(cell: string): ColumnRole | null {
  const key = cell.trim().toLowerCase().replace(/\s+/g, "");
  const raw = cell.trim().toLowerCase();
  if (["แถม", "ของแถม", "free", "freeqty"].includes(key)) return "free";
  if (["จำนวนเงิน", "ยอด", "amount", "total", "pre-vat"].includes(key) || raw.includes("ยอดรวม")) return "amount";
  if (["ราคาต่อหน่วย", "ราคา", "unitprice", "price"].includes(key) || raw.includes("ราคาต่อ")) return "price";
  if (["จำนวน", "qty", "quantity"].includes(key) || raw.includes("จำนวน")) return "qty";
  if (["หน่วย", "unit"].includes(key)) return "unit";
  if (
    ["ชื่อสินค้า", "ชื่อ", "รายการ", "สินค้า", "name", "item", "description"].includes(key) ||
    raw.includes("รายละเอียด")
  ) {
    return "name";
  }
  return null;
}

function looksLikeHeader(row: string[]): boolean {
  return row.some((cell) => roleOf(cell) !== null);
}

function cleanNumber(value: string | undefined): string {
  const raw = (value ?? "").trim().replace(/,/g, "");
  return raw === "" ? "0" : raw;
}

function amountFromCell(cell: string | undefined): string {
  const tokens = [...(cell ?? "").matchAll(/\d[\d,]*\.\d{2}/g)].map((match) => cleanNumber(match[0] ?? ""));
  if (tokens.length === 0) return cleanNumber(cell);
  return tokens.length === 1 ? tokens[0]! : tokens.at(-1)!;
}

export function parseTabular(rows: string[][]): TabularParse {
  const warnings: string[] = [];
  if (rows.length === 0) return { lines: [], warnings };

  const header = looksLikeHeader(rows[0] ?? []);
  const roles = new Map<ColumnRole, number>();
  if (header) {
    (rows[0] ?? []).forEach((cell, index) => {
      const role = roleOf(cell);
      if (role && !roles.has(role)) roles.set(role, index);
    });
  } else {
    roles.set("name", 0);
    roles.set("qty", 1);
    roles.set("unit", 2);
    roles.set("amount", 3);
  }

  const data = header ? rows.slice(1) : rows;
  const lines: DraftLine[] = [];
  data.forEach((row, index) => {
    const name = (row[roles.get("name") ?? 0] ?? "").trim();
    if (!name) return;
    const quantity = cleanNumber(row[roles.get("qty") ?? 1]);
    const unit = (row[roles.get("unit") ?? 2] ?? "").trim() || "หน่วย";
    const amountCell = roles.has("amount") ? row[roles.get("amount") ?? 3] : undefined;
    const priceCell = roles.has("price") ? row[roles.get("price") ?? -1] : undefined;
    let amount = amountFromCell(amountCell);
    if ((amountCell ?? "").trim() === "" && priceCell) {
      amount = amountFromCell(priceCell);
    }
    lines.push({
      rowId: `row-${index + 1}`,
      name,
      quantity,
      unit,
      amount,
      freeQuantity: cleanNumber(roles.has("free") ? row[roles.get("free") ?? -1] : "0"),
      isFreeGift: false,
    });
  });

  if (lines.length === 0) warnings.push("ไม่พบรายการในตาราง");
  return { lines, warnings };
}
