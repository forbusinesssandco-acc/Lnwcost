import { afterEach, describe, expect, it, vi } from "vitest";
import { openCompanyDb, requireCompanyAccount, setActiveCompanyAccount } from "@/lib/companies/account-db";
import { ensureCompanies, resetCompaniesBoot } from "@/lib/companies/store";

afterEach(() => {
  setActiveCompanyAccount("");
  resetCompaniesBoot();
  vi.unstubAllGlobals();
});

describe("company account database", () => {
  it("refuses company access without a signed-in account", () => {
    setActiveCompanyAccount("");
    expect(() => requireCompanyAccount()).toThrow("company_account_required");
  });

  it("opens separate databases for separate Google accounts", async () => {
    const opened: string[] = [];
    vi.stubGlobal("indexedDB", {
      open(name: string) {
        opened.push(name);
        const request: { result: IDBDatabase; onsuccess?: () => void } = { result: {} as IDBDatabase };
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
    });
    setActiveCompanyAccount("account-a");
    await openCompanyDb();
    setActiveCompanyAccount("account-b");
    await openCompanyDb();
    expect(opened).toEqual(["lnwcost-companies:account-a", "lnwcost-companies:account-b"]);
  });

  it("never returns one account's saved companies to a new account", async () => {
    const rows = new Map<string, { id: string; legalName: string; phone: string; taxId: string; isDefault: boolean }[]>([
      ["lnwcost-companies:account-with-company", [{ id: "private", legalName: "Private company", phone: "", taxId: "", isDefault: true }]],
    ]);
    vi.stubGlobal("indexedDB", {
      open(name: string) {
        const db = {
          transaction: () => ({
            objectStore: () => ({
              getAll() {
                const request: { result: unknown[]; onsuccess?: () => void } = { result: rows.get(name) ?? [] };
                queueMicrotask(() => request.onsuccess?.());
                return request;
              },
            }),
          }),
        } as unknown as IDBDatabase;
        const request: { result: IDBDatabase; onsuccess?: () => void } = { result: db };
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
    });
    setActiveCompanyAccount("account-with-company");
    expect((await ensureCompanies(true)).map((row) => row.id)).toEqual(["private"]);
    setActiveCompanyAccount("new-account");
    expect(await ensureCompanies(true)).toEqual([]);
  });
});
