import { describe, expect, it } from "vitest";
import { holdQuota, paceSheetsCall, retryDelayMs, SHEETS_BUDGET_WINDOW_MS, SHEETS_USER_BUDGET } from "@/lib/sheets/quota";

describe("retryDelayMs", () => {
  it("honors Retry-After seconds and caps the wait", () => {
    expect(retryDelayMs(0, "2", 0, 0)).toBe(2000);
    expect(retryDelayMs(0, "120", 0, 0)).toBe(20_000);
  });

  it("honors a Retry-After date", () => {
    const now = Date.parse("2026-11-23T00:00:00.000Z");
    expect(retryDelayMs(0, "Mon, 23 Nov 2026 00:00:03 GMT", now, 0)).toBe(3000);
  });

  it("backs off when the header is missing", () => {
    expect(retryDelayMs(0, null, 0, 0)).toBe(1000);
    expect(retryDelayMs(1, null, 0, 0)).toBe(2000);
    expect(retryDelayMs(8, null, 0, 0)).toBe(16_000);
  });
});

describe("paceSheetsCall", () => {
  it("waits until the per-user window has room", async () => {
    let now = 1_000_000;
    const sleeps: number[] = [];
    const deps = {
      now: () => now,
      sleep: async (ms: number) => {
        sleeps.push(ms);
        now += ms;
      },
    };
    const key = `budget-${Math.random()}`;
    for (let call = 0; call < SHEETS_USER_BUDGET; call += 1) {
      await paceSheetsCall(key, deps);
    }
    expect(sleeps).toEqual([]);
    const extra = paceSheetsCall(key, deps);
    await extra;
    expect(sleeps.length).toBe(1);
    expect(now - 1_000_000).toBeGreaterThanOrEqual(SHEETS_BUDGET_WINDOW_MS);
  });

  it("waits out a quota hold before the next call", async () => {
    let now = 5_000;
    const sleeps: number[] = [];
    const deps = {
      now: () => now,
      sleep: async (ms: number) => {
        sleeps.push(ms);
        now += ms;
      },
    };
    const key = `hold-${Math.random()}`;
    holdQuota(key, 8_000, now);
    await paceSheetsCall(key, deps);
    expect(sleeps).toEqual([8_000]);
  });
});
