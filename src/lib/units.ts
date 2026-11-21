import { Decimal, tryDec } from "@/lib/money";

interface UnitRule {
  standard: string;
  factor: Decimal;
}

const RULES = new Map<string, UnitRule>();

function add(standard: string, factor: string, aliases: string[]) {
  const rule = { standard, factor: new Decimal(factor) };
  for (const alias of aliases) {
    RULES.set(alias, rule);
  }
}

add("ชิ้น", "1", ["ชิ้น", "ตัว", "pcs", "pc", "piece", "pieces", "ea", "unit", "หน่วย", "อัน", "ลูก"]);
add("กก.", "1", ["กก", "kg", "kgs", "กิโลกรัม", "kilogram", "kilograms"]);
add("กก.", "0.001", ["กรัม", "g", "gram", "grams"]);
add("กก.", "0.000001", ["มก", "mg"]);
add("ลิตร", "1", ["ลิตร", "l", "lt", "liter", "litre", "liters", "litres"]);
add("ลิตร", "0.001", ["มล", "ml", "cc"]);
add("เมตร", "1", ["เมตร", "m", "ม"]);
add("เมตร", "0.01", ["ซม", "cm"]);
add("เมตร", "0.001", ["มม", "mm"]);
add("ชั่วโมง", "1", ["ชั่วโมง", "ชม", "hr", "hrs", "hour", "hours"]);
add("ชั่วโมง", "0.0166666666666666666667", ["นาที", "min", "mins", "minute", "minutes"]);
add("งาน", "1", ["งาน", "job"]);
add("ชุด", "1", ["ชุด", "set", "sets"]);

function unitKey(unit: string): string {
  return unit.trim().toLowerCase().replace(/\s+/g, "").replace(/\.$/, "");
}

export function convertQuantity(quantity: Decimal, unit: string): { quantity: Decimal; unit: string } {
  const rule = RULES.get(unitKey(unit));
  if (!rule) {
    return { quantity, unit: unit.trim() || "หน่วย" };
  }
  if (rule.standard === "ชั่วโมง" && unitKey(unit) !== "ชั่วโมง" && unitKey(unit) !== "ชม" && !["hr", "hrs", "hour", "hours"].includes(unitKey(unit))) {
    return { quantity: quantity.div(60), unit: rule.standard };
  }
  return { quantity: quantity.times(rule.factor), unit: rule.standard };
}

export function toStandard(quantity: string, unit: string): { quantity: string; unit: string } {
  const parsed = tryDec(quantity) ?? new Decimal(0);
  const converted = convertQuantity(parsed, unit);
  return { quantity: converted.quantity.toString(), unit: converted.unit };
}
