import { describe, expect, it, vi } from "vitest";
import { resolveImportSaveFlow } from "@/lib/home-import/save-to-sheet";
import * as importSaveTarget from "@/lib/import-save-target";

describe("resolveImportSaveFlow", () => {
  it("maps pick result from resolveImportSaveTarget", async () => {
    const spy = vi.spyOn(importSaveTarget, "resolveImportSaveTarget").mockResolvedValue({
      kind: "pick",
      compatible: [{ id: "s1", title: "ฐานข้อมูลรวม" }],
      defaultId: "s1",
    });
    const result = await resolveImportSaveFlow({
      accountId: "a",
      activeSpreadsheetId: "",
      onDropDead: () => undefined,
    });
    expect(result).toEqual({
      kind: "pick",
      compatible: [{ id: "s1", title: "ฐานข้อมูลรวม" }],
      defaultId: "s1",
    });
    spy.mockRestore();
  });
});