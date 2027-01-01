import { describe, expect, it } from "vitest";
import { isOverdue, isWorkItemDone, monthCells, workItemDates } from "@/lib/goods-watch";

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

