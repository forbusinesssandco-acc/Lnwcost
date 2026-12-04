import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildDraftSnapshot,
  isProjectExpenseDraftComplete,
  isProjectExpenseDraftStarted,
  projectExpenseDraftStorageKey,
  readProjectExpenseDraft,
  writeProjectExpenseDraft,
} from "@/lib/projects/expense-draft-store";

describe("project expense draft store", () => {
  const account = "acct";
  const sheet = "spreadsheet-id-012345678901234567";
  const tab = "งาน A";
  const memory = new Map<string, string>();

  beforeEach(() => {
    memory.clear();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memory.set(key, value);
      },
      removeItem: (key: string) => {
        memory.delete(key);
      },
    });
    vi.stubGlobal("window", { ...globalThis.window, localStorage });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("round-trips draft slots in localStorage", () => {
    const key = projectExpenseDraftStorageKey(account, sheet, tab);
    memory.delete(key);

    const snapshot = buildDraftSnapshot([
      {
        draft: {
          name: "ปั๊ม",
          quantity: "2",
          unitExVat: "1000",
          discount: "",
          purchaseDate: "2026-12-05",
          supplier: "ร้าน A",
          note: "",
        },
        markupPct: 15,
      },
    ]);

    expect(writeProjectExpenseDraft(account, sheet, tab, snapshot)).toBeNull();
    expect(readProjectExpenseDraft(account, sheet, tab)).toEqual(snapshot);
    memory.delete(key);
  });

  it("knows complete vs started drafts", () => {
    const empty = {
      name: "",
      quantity: "1",
      unitExVat: "",
      discount: "",
      purchaseDate: "",
      supplier: "",
      note: "",
    };
    expect(isProjectExpenseDraftStarted(empty)).toBe(false);
    expect(isProjectExpenseDraftComplete(empty)).toBe(false);

    const partial = { ...empty, name: "ปั๊ม" };
    expect(isProjectExpenseDraftStarted(partial)).toBe(true);
    expect(isProjectExpenseDraftComplete(partial)).toBe(false);

    const full = {
      ...empty,
      name: "ปั๊ม",
      quantity: "2",
      unitExVat: "1000",
      supplier: "ร้าน A",
      purchaseDate: "2026-12-05",
    };
    expect(isProjectExpenseDraftComplete(full)).toBe(true);
  });
});