import { afterEach, describe, expect, it, vi } from "vitest";
import { setActiveCompanyAccount } from "@/lib/companies/account-db";
import { ensureCompaniesWithSheet } from "@/lib/sheets/pull-companies";
import { pushCompaniesToSheet } from "@/lib/sheets/push-companies";
vi.mock("@/lib/sheets/pull-companies", () => ({ ensureCompaniesWithSheet: vi.fn().mockResolvedValue([]) }));
vi.mock("@/lib/sheets/push-companies", () => ({ pushCompaniesToSheet: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/sheets/push-issued-doc", () => ({ pushIssuedDocToSheet: vi.fn().mockResolvedValue({ ok: false, error: "sheet failed" }) }));
import { persistIssuedDocPdfAndSheet, pushIssuedDocSheetFromEditor } from "@/lib/po/issued-doc-persist";

describe("persistIssuedDocPdfAndSheet rollback", () => {
  afterEach(() => {
    setActiveCompanyAccount("");
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("trashes the newly uploaded PDF when the sheet write fails", async () => {
    setActiveCompanyAccount("account");
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: "new-pdf", url: "https://drive.google.com/file/d/new-pdf/view" }) })
      .mockResolvedValueOnce({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const result = await persistIssuedDocPdfAndSheet({
      bytes: new Uint8Array([1]), docNumber: "PO-1", sellerName: "Supplier", folderId: "folder",
      spreadsheetId: "spreadsheet", document: {} as never, accountId: "account", signedIn: true,
    });
    expect(result.ok).toBe(false);
    expect(JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string)).toEqual({ fileIds: ["new-pdf"] });
  });

  it("does not push a document after the active account changes", async () => {
    let finishLoad: ((rows: []) => void) | undefined;
    vi.mocked(ensureCompaniesWithSheet).mockImplementationOnce(() => new Promise((resolve) => { finishLoad = resolve; }));
    setActiveCompanyAccount("account");
    const pending = pushIssuedDocSheetFromEditor("spreadsheet", {} as never, "account", true);
    setActiveCompanyAccount("other-account");
    finishLoad?.([]);
    await expect(pending).resolves.toMatchObject({ ok: false });
    expect(pushCompaniesToSheet).not.toHaveBeenCalled();
  });
});
