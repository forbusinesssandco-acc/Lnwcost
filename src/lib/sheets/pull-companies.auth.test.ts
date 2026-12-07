import { describe, expect, it } from "vitest";
import { ensureCompaniesWithSheet, loadSettingsCompanies } from "@/lib/sheets/pull-companies";

describe("pull-companies auth gate", () => {
  it("loadSettingsCompanies returns empty when logged out", async () => {
    await expect(loadSettingsCompanies("any-sheet", false)).resolves.toEqual([]);
  });

  it("ensureCompaniesWithSheet returns empty when logged out", async () => {
    await expect(ensureCompaniesWithSheet("any-sheet", false)).resolves.toEqual([]);
  });
});