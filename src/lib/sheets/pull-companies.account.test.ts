import { afterEach, describe, expect, it, vi } from "vitest";
import { setActiveCompanyAccount } from "@/lib/companies/account-db";

const { ensureCompanies, listCompanies, mergeCompaniesFromSheetRows, peekCachedCompaniesList } = vi.hoisted(() => ({
  ensureCompanies: vi.fn(),
  listCompanies: vi.fn(),
  mergeCompaniesFromSheetRows: vi.fn(),
  peekCachedCompaniesList: vi.fn(() => null),
}));
vi.mock("@/lib/companies/store", () => ({
  ensureCompanies,
  listCompanies,
  mergeCompaniesFromSheetRows,
  peekCachedCompaniesList,
}));
vi.mock("@/lib/sheets/client-fetch-cache", () => ({
  cachedClientFetch: (_key: string, load: () => Promise<unknown>) => load(),
  invalidateSpreadsheetClientCache: vi.fn(),
}));
vi.mock("@/lib/sheets/push-companies", () => ({ pushCompaniesToSheet: vi.fn() }));

import { loadSettingsCompanies } from "@/lib/sheets/pull-companies";

afterEach(() => {
  setActiveCompanyAccount("");
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("company loading during account switch", () => {
  it("does not publish the old account's local rows after switching", async () => {
    let finishLoad: ((rows: unknown[]) => void) | undefined;
    ensureCompanies.mockImplementationOnce(() => new Promise((resolve) => { finishLoad = resolve; }));
    setActiveCompanyAccount("account-a");
    const onRows = vi.fn();
    const pending = loadSettingsCompanies(undefined, true, onRows);
    setActiveCompanyAccount("account-b");
    finishLoad?.([{ id: "old-company" }]);
    await expect(pending).resolves.toEqual([]);
    expect(onRows).not.toHaveBeenCalled();
  });

  it("stops old sheet loading before reconciliation after switching", async () => {
    ensureCompanies.mockResolvedValueOnce([]);
    let finishFetch: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => { finishFetch = resolve; }));
    vi.stubGlobal("fetch", fetchMock);
    setActiveCompanyAccount("account-c");
    const pending = loadSettingsCompanies("sheet-c", true);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    setActiveCompanyAccount("account-d");
    finishFetch?.(new Response(JSON.stringify({ rows: [] }), { status: 200 }));
    await expect(pending).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(listCompanies).not.toHaveBeenCalled();
    expect(mergeCompaniesFromSheetRows).not.toHaveBeenCalled();
  });
});
