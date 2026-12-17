import { describe, expect, it } from "vitest";
import { isOverdue, monthCells } from "@/lib/goods-watch";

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
