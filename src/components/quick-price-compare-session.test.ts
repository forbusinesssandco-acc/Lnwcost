import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadStoredQuickCompareSession,
  saveQuickCompareSession,
} from "@/components/quick-price-compare-session";

const store = new Map<string, string>();

vi.stubGlobal("sessionStorage", {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => {
    store.set(key, value);
  },
  removeItem: (key: string) => {
    store.delete(key);
  },
  key: (index: number) => [...store.keys()][index] ?? null,
  get length() {
    return store.size;
  },
});

describe("quick compare session storage", () => {
  beforeEach(() => {
    store.clear();
  });

  it("does not load another account's rows", () => {
    saveQuickCompareSession("acct-a", {
      rows: [{ id: "1", name: "A", totalPrice: "10", quantity: "1" }],
      groupName: "ของเอ",
    });
    expect(loadStoredQuickCompareSession("acct-b")).toBeNull();
    expect(loadStoredQuickCompareSession("acct-a")?.groupName).toBe("ของเอ");
  });
});
