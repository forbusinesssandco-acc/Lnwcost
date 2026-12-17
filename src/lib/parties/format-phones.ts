import { formatThaiPhone } from "@/lib/format/thai-phone";

/** เบอร์เดียวหรือหลายหมายเลขคั่นด้วย comma — จัดรูปแบบขีดคั่นตามมาตรฐานไทย */
export function formatPartyPhoneDisplay(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed
    .split(",")
    .map((part) => formatThaiPhone(part.trim()))
    .filter(Boolean)
    .join(", ");
}

/** รวมเบอร์สำหรับ PDF/ชีตเมื่อมีมากกว่าหนึ่งหมายเลข */
export function joinPartyPhones(primary: string, alternate?: string): string {
  const parts = [primary, alternate ?? ""].map((value) => formatThaiPhone(value.trim())).filter(Boolean);
  return [...new Set(parts)].join(", ");
}