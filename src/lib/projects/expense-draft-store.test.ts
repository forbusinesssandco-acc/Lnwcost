import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  expenseRowSignature,
  savedBatchMatches,
  applyCatalogItemPick,
  applyItemNameInput,
  buildDraftSnapshot,
  isProjectExpenseDraftComplete,
  isProjectExpenseDraftStarted,
  projectExpenseDraftStorageKey,
  readProjectExpenseDraft,
  renameProjectExpenseStorage,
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

  it("moves draft storage when the project is renamed", () => {
    const snapshot = buildDraftSnapshot([
      {
        draft: {
          name: "ปั๊ม",
          quantity: "1",
          unitExVat: "10",
          discount: "",
          purchaseDate: "",
          supplier: "",
          note: "",
        },
        markupPct: 20,
      },
    ]);
    expect(writeProjectExpenseDraft(account, sheet, tab, snapshot)).toBeNull();
    renameProjectExpenseStorage(account, sheet, tab, "งาน B");
    expect(readProjectExpenseDraft(account, sheet, tab)).toBeNull();
    expect(readProjectExpenseDraft(account, sheet, "งาน B")).toEqual(snapshot);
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
describe("item name autofill", () => {
  const blank = { name: "", quantity: "1", unitExVat: "", discount: "", purchaseDate: "", supplier: "", note: "" };
  const item = { name: "Bolt", unitPrice: "450.00", supplierName: "ACME" };

  it("clears autofilled price and supplier when the item name is erased", () => {
    const cleared = applyItemNameInput(applyCatalogItemPick(blank, item), "");
    expect([cleared.unitExVat, cleared.supplier]).toEqual(["", ""]);
  });

  it("keeps values the user typed or edited", () => {
    const picked = applyCatalogItemPick({ ...blank, supplier: "Mine", note: "n" }, item);
    const cleared = applyItemNameInput({ ...picked, unitExVat: "500" }, "");
    expect([cleared.unitExVat, cleared.supplier, cleared.note]).toEqual(["500", "Mine", "n"]);
    expect(applyItemNameInput({ ...blank, unitExVat: "9", supplier: "S" }, "").unitExVat).toBe("9");
  });

  it("does not clear while the name is only being edited", () => {
    expect(applyItemNameInput(applyCatalogItemPick(blank, item), "Bol").unitExVat).toBe("450.00");
  });
});
describe("saved batch", () => {
  const rows = [
    { sheetRow: 2, values: ["1", "A", "1"] },
    { sheetRow: 3, values: ["2", "B", "1"] },
  ];
  const batch = [{ sheetRow: 3, signature: expenseRowSignature(rows[1]!.values) }];

  it("matches while the row is unchanged, ignoring the line number", () => {
    expect(savedBatchMatches(batch, [rows[0]!, { sheetRow: 3, values: ["9", "B", "1"] }])).toBe(true);
  });

  it("refuses when rows shifted or the batch is empty", () => {
    expect(savedBatchMatches(batch, [{ sheetRow: 2, values: ["1", "B", "1"] }])).toBe(false);
    expect(savedBatchMatches(batch, [rows[0]!, { sheetRow: 3, values: ["2", "C", "1"] }])).toBe(false);
    expect(savedBatchMatches([], rows)).toBe(false);
  });
});