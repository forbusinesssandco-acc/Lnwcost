import { describe, expect, it } from "vitest";
import { draftSchema } from "@/lib/draft-schema";
import { formatDisplayDate, localCalendarIsoDate, monthDayGrid, normalizeFlexibleDate } from "@/lib/dates";

describe("localCalendarIsoDate", () => {
  it("uses local calendar day, not UTC", () => {
    expect(localCalendarIsoDate(new Date(2026, 11, 2, 15, 30))).toBe("2026-12-02");
  });
});

describe("normalizeFlexibleDate", () => {
  it("keeps a valid ISO date", () => {
    expect(normalizeFlexibleDate("2026-11-24")).toBe("2026-11-24");
  });

  it("reads day-first numeric dates and Buddhist years", () => {
    expect(normalizeFlexibleDate("24/11/2569")).toBe("2026-11-24");
    expect(normalizeFlexibleDate("24-11-2026")).toBe("2026-11-24");
    expect(normalizeFlexibleDate("1.3.2026")).toBe("2026-03-01");
    expect(normalizeFlexibleDate("24112569")).toBe("2026-11-24");
  });

  it("reads year-first and Thai month names", () => {
    expect(normalizeFlexibleDate("2026/11/24")).toBe("2026-11-24");
    expect(normalizeFlexibleDate("24 พฤศจิกายน 2569")).toBe("2026-11-24");
    expect(normalizeFlexibleDate("24 พ.ย. 2569")).toBe("2026-11-24");
  });

  it("shows every accepted input as DD-MM-YYYY", () => {
    expect(formatDisplayDate("2026-11-24")).toBe("24-11-2569");
    expect(formatDisplayDate("24/11/2569")).toBe("24-11-2569");
    expect(formatDisplayDate("24-11-2026")).toBe("24-11-2569");
    expect(formatDisplayDate("24 พ.ย. 2569")).toBe("24-11-2569");
    expect(formatDisplayDate("2026-11-24", "/")).toBe("24/11/2569");
  });

  it("drops dates that are not a real day", () => {
    expect(normalizeFlexibleDate("32/13/2026")).toBe("");
    expect(normalizeFlexibleDate("ไม่ทราบ")).toBe("");
  });
});

describe("monthDayGrid", () => {
  it("starts November 2026 on Sunday", () => {
    const cells = monthDayGrid(2026, 11);
    expect(cells[0]).toBe(1);
    expect(cells.filter((day) => day === 30).length).toBe(1);
  });
});

describe("draftSchema dates", () => {
  it("accepts a Buddhist slash date on the document", () => {
    const parsed = draftSchema.safeParse({
      docId: "doc-12345678",
      docType: "quote",
      docNumber: "QT-1",
      docDate: "24/11/2569",
      supplierName: "ร้านเอ",
      vatMode: "exclusive",
      billDiscount: "0",
      statedTotal: "100",
      currency: "THB",
      source: "pdf",
      contentHash: "a".repeat(64),
      note: "",
      dueDate: "1 ธันวาคม 2569",
      lines: [
        {
          rowId: "line-1",
          name: "เหล็ก",
          quantity: "1",
          unit: "เส้น",
          amount: "100",
          freeQuantity: "0",
          isFreeGift: false,
        },
      ],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.docDate).toBe("2026-11-24");
      expect(parsed.data.dueDate).toBe("2026-12-01");
    }
  });
});
