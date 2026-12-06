import Decimal from "decimal.js";

const DIGIT = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const UNIT = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

function readUpToSix(raw: string, loneOneAsEt: boolean): string {
  const num = raw.replace(/^0+/, "");
  if (!num) return "";
  if (loneOneAsEt && num === "1") return "เอ็ด";
  const len = num.length;
  let result = "";
  for (let i = 0; i < len; i++) {
    const digit = Number(num[i]);
    if (digit === 0) continue;
    if (i === len - 1 && digit === 1 && len > 1) result += "เอ็ด";
    else if (i === len - 2 && digit === 2) result += "ยี่";
    else if (i === len - 2 && digit === 1) result += "";
    else result += DIGIT[digit];
    result += UNIT[len - i - 1] ?? "";
  }
  return result;
}

function integerText(value: number): string {
  if (value === 0) return "ศูนย์";
  const groups: number[] = [];
  let rest = value;
  while (rest > 0) {
    groups.push(rest % 1_000_000);
    rest = Math.floor(rest / 1_000_000);
  }
  let text = "";
  for (let i = groups.length - 1; i >= 0; i--) {
    const part = readUpToSix(String(groups[i] ?? 0), i === 0 && groups.length > 1 && groups[0] === 1);
    if (part) text += part;
    if (i > 0 && (part || text)) text += "ล้าน";
  }
  return text;
}

/** Thai legal amount, for example 9630 → เก้าพันหกร้อยสามสิบบาทถ้วน. */
export function bahtText(value: string): string {
  const cleaned = value.replace(/,/g, "").trim();
  const amount = new Decimal(/^-?\d+(\.\d+)?$/.test(cleaned) ? cleaned : "0").toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const negative = amount.isNeg();
  const abs = amount.abs();
  const whole = abs.trunc().toNumber();
  const satang = abs.minus(abs.trunc()).mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  const body = `${integerText(whole)}บาท${satang === 0 ? "ถ้วน" : `${readUpToSix(String(satang), false)}สตางค์`}`;
  return negative ? `ลบ${body}` : body;
}

const BAHT_WORD_BODY =
  /^(?:ลบ)?(?:ศูนย์|หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|ยี่|เอ็ด|สิบ|ร้อย|พัน|หมื่น|แสน|ล้าน)+บาท(?:ถ้วน|(?:ศูนย์|หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|ยี่|เอ็ด|สิบ|ร้อย|พัน|หมื่น|แสน|ล้าน)+สตางค์)$/;

/** Spoken net totals from PDF footers are not contact names. */
export function isThaiBahtAmountWords(text: string): boolean {
  const compact = text.replace(/[()（）\s]/g, "").trim();
  if (!compact) return false;
  return BAHT_WORD_BODY.test(compact);
}
