export type GoodsWatchSource = "po" | "manual";

export type GoodsWatchItem = {
  id: string;
  source: GoodsWatchSource;
  poRecordId: string;
  title: string;
  supplierName: string;
  followUpDate: string;
};

export type PoReceiptType = "goods" | "shipping";

export type PoReceiptEvent = {
  id: string;
  itemRowId: string;
  itemName: string;
  type: PoReceiptType;
  quantity: number;
  unit: string;
  receivedDate: string;
  receivedBy: string;
};

export type PoReceiptLine = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  suggestedType: PoReceiptType;
  receivedQuantity: number;
  receivedShippingQuantity: number;
  totalRecordedQuantity: number;
  history: PoReceiptEvent[];
};

/** ตรวจจากชื่อรายการเท่านั้น เป็นคำแนะนำให้ผู้ใช้แก้ประเภทได้ก่อนบันทึก */
export function suggestPoReceiptType(name: string): PoReceiptType {
  return /ค่าขนส่ง|ค่าจัดส่ง|ค่าจัดส่งสินค้า|ค่าขนย้าย|ค่าระวาง|ค่าส่ง|freight|shipping|delivery\s*(fee|charge)|transport(ation)?\s*(fee|charge)/i.test(name)
    ? "shipping"
    : "goods";
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function isOverdue(followUpDate: string, today: string): boolean {
  return isIsoDate(followUpDate) && isIsoDate(today) && followUpDate < today;
}

/** Monday-first month grid. `null` is a blank cell. */
export function monthCells(year: number, month: number): (number | null)[] {
  const first = new Date(year, month - 1, 1);
  const pad = (first.getDay() + 6) % 7;
  const days = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = Array.from({ length: pad }, () => null);
  for (let day = 1; day <= days; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
