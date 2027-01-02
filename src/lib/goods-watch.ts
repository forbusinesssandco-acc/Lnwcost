import type { WorkStatusCardTone } from "@/lib/work-status-card-tone";

export type GoodsWatchSource = "po" | "manual" | "issued" | "captured";

export const GOODS_WATCH_LINK_ISSUED_LABEL = "เชื่อมเอกสาร";
export const GOODS_WATCH_MANUAL_LABEL = "กำหนดเอง";

export type GoodsWatchItem = {
  id: string;
  source: GoodsWatchSource;
  poRecordId: string;
  title: string;
  supplierName: string;
  followUpDate: string;
  statusId: string;
  projectTitle: string;
  docKind: string;
  docId: string;
  docNumber: string;
  driveFileId: string;
  docMissing: boolean;
  detail: string;
};

export type WorkChecklistItem = {
  id: string;
  watchId: string;
  title: string;
  dueDate: string;
  done: boolean;
  sort: number;
};

export type WorkEvent = {
  id: string;
  watchId: string;
  eventDate: string;
  note: string;
  createdBy: string;
};

export type WorkStatus = {
  id: string;
  label: string;
  isDone: boolean;
  sort: number;
  tone: WorkStatusCardTone;
};

export type WorkBoard = {
  items: GoodsWatchItem[];
  checklist: WorkChecklistItem[];
  events: WorkEvent[];
  statuses: WorkStatus[];
};

export const DEFAULT_WORK_STATUSES: WorkStatus[] = [
  { id: "todo", label: "รอดำเนินการ", isDone: false, sort: 1, tone: "neutral" },
  { id: "doing", label: "กำลังทำ", isDone: false, sort: 2, tone: "mint" },
  { id: "done", label: "เสร็จแล้ว", isDone: true, sort: 3, tone: "positive" },
];

export function workItemDates(item: GoodsWatchItem, checklist: WorkChecklistItem[]): string[] {
  const dates = new Set<string>();
  if (isIsoDate(item.followUpDate)) dates.add(item.followUpDate);
  for (const row of checklist) {
    if (row.watchId === item.id && isIsoDate(row.dueDate)) dates.add(row.dueDate);
  }
  return [...dates];
}

export function isWorkItemDone(
  item: GoodsWatchItem,
  checklist: WorkChecklistItem[],
  statuses: WorkStatus[],
): boolean {
  if (statuses.some((status) => status.id === item.statusId && status.isDone)) return true;
  const rows = checklist.filter((row) => row.watchId === item.id);
  return rows.length > 0 && rows.every((row) => row.done);
}

export function isWorkItemOverdue(
  item: GoodsWatchItem,
  checklist: WorkChecklistItem[],
  statuses: WorkStatus[],
  today: string,
): boolean {
  if (isWorkItemDone(item, checklist, statuses)) return false;
  return workItemDates(item, checklist).some((date) => isOverdue(date, today));
}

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

export function bangkokWorkDate(now: Date): string {
  const local = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return local.toISOString().slice(0, 10);
}

export function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
