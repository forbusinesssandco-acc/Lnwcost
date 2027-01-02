import { describe, expect, it } from "vitest";
import { bangkokWorkDate, isOverdue, isWorkItemDone, monthCells, workItemDates } from "@/lib/goods-watch";
import { cachedClientFetch, invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";

it("changes the work date at midnight in Bangkok", () => {
  expect(bangkokWorkDate(new Date("2026-12-31T16:59:59Z"))).toBe("2026-12-31");
  expect(bangkokWorkDate(new Date("2026-12-31T17:00:00Z"))).toBe("2027-01-01");
});

it("does not restore stale work data after invalidation", async () => {
  const key = "sheet:work-race:goods-watch";
  let finish!: (value: string) => void;
  const old = cachedClientFetch(key, () => new Promise<string>((resolve) => { finish = resolve; }));
  invalidateSpreadsheetClientCache("work-race");
  await cachedClientFetch(key, async () => "new");
  finish("old");
  await old;
  expect(await cachedClientFetch(key, async () => "miss")).toBe("new");
  invalidateSpreadsheetClientCache("work-race");
});

it("does not re-cache an invalidated request even without a replacement in flight", async () => {
  const key = "sheet:work-invalidation:goods-watch";
  let finish!: (value: string) => void;
  const stale = cachedClientFetch(key, () => new Promise<string>((resolve) => { finish = resolve; }));
  invalidateSpreadsheetClientCache("work-invalidation");
  finish("old");
  await stale;
  expect(await cachedClientFetch(key, async () => "fresh")).toBe("fresh");
  invalidateSpreadsheetClientCache("work-invalidation");
});

describe("goods watch dates", () => {
  it("keeps a follow-up overdue until the date is today or later", () => {
    expect(isOverdue("2026-12-16", "2026-12-17")).toBe(true);
    expect(isOverdue("2026-12-17", "2026-12-17")).toBe(false);
  });

  it("starts December 2026 on Tuesday", () => {
    const cells = monthCells(2026, 12);
    expect(cells[0]).toBe(null);
    expect(cells[1]).toBe(1);
    expect(cells.filter((day) => day != null)).toHaveLength(31);
  });
});

describe("work item completion", () => {
  const item = {
    id: "w1",
    source: "manual" as const,
    poRecordId: "",
    title: "งาน",
    supplierName: "",
    followUpDate: "2026-12-20",
    statusId: "todo",
    projectTitle: "",
    docKind: "",
    docId: "",
    docNumber: "",
    driveFileId: "",
    docMissing: false,
    detail: "",
  };
  const statuses = [
    { id: "todo", label: "รอดำเนินการ", isDone: false, sort: 1, tone: "neutral" as const },
    { id: "done", label: "เสร็จแล้ว", isDone: true, sort: 2, tone: "positive" as const },
  ];

  it("counts checklist dates and treats a finished status or full checklist as done", () => {
    const checklist = [
      { id: "c1", watchId: "w1", title: "ย่อย", dueDate: "2026-12-22", done: true, sort: 1 },
    ];
    expect(workItemDates(item, checklist)).toEqual(["2026-12-20", "2026-12-22"]);
    expect(isWorkItemDone(item, checklist, statuses)).toBe(true);
    expect(isWorkItemDone({ ...item, statusId: "done" }, [], statuses)).toBe(true);
    expect(isWorkItemDone(item, [], statuses)).toBe(false);
  });
});

