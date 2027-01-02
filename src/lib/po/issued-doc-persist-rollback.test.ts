import { afterEach, describe, expect, it, vi } from "vitest";
import { setActiveCompanyAccount } from "@/lib/companies/account-db";
import { ensureCompaniesWithSheet } from "@/lib/sheets/pull-companies";
import { pushCompaniesToSheet } from "@/lib/sheets/push-companies";
vi.mock("@/lib/sheets/pull-companies", () => ({ ensureCompaniesWithSheet: vi.fn().mockResolvedValue([]) }));
vi.mock("@/lib/sheets/push-companies", () => ({ pushCompaniesToSheet: vi.fn().mockResolvedValue(undefined) }));
import { persistIssuedDocPdfAndSheet, pushIssuedDocSheetFromEditor } from "@/lib/po/issued-doc-persist";

describe("persistIssuedDocPdfAndSheet rollback", () => {
  afterEach(() => {
    setActiveCompanyAccount("");
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  const options = {
    bytes: new Uint8Array([1]), docNumber: "PO-1", sellerName: "Supplier", folderId: "folder",
    spreadsheetId: "spreadsheet", document: { kind: "po" } as never, accountId: "account", signedIn: true,
  };

  function mockUpload() {
    setActiveCompanyAccount("account");
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ id: "new-pdf", url: "https://drive.google.com/file/d/new-pdf/view" }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it.each([
    [200, ["new-pdf"], "ย้าย PDF ไปถังขยะแล้ว"],
    [200, ["other"], "ยืนยันการย้าย PDF ไปถังขยะไม่ได้"],
    [503, ["new-pdf"], "ยืนยันการย้าย PDF ไปถังขยะไม่ได้"],
  ] as const)("checks the Drive receipt after a rejected write (%s, %j)", async (status, trashed, message) => {
    const fetchMock = mockUpload()
      .mockResolvedValueOnce(Response.json({ mainSaved: false, error: "sheet failed" }, { status: 403 }))
      .mockResolvedValueOnce(Response.json({ trashed }, { status }));
    const result = await persistIssuedDocPdfAndSheet(options);
    expect(result.ok).toBe(false);
    expect(result.error).toContain(message);
    expect(fetchMock.mock.calls[2][0]).toBe("/api/drive/file");
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ fileIds: ["new-pdf"] });
  });

  it("keeps the PDF after a mirror warning", async () => {
    const fetchMock = mockUpload().mockResolvedValueOnce(Response.json({ ok: true, kindError: "mirror failed" }));
    await expect(persistIssuedDocPdfAndSheet(options)).resolves.toMatchObject({
      ok: true, kindError: "mirror failed", drive: { id: "new-pdf" },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps the PDF when local storage is full after the server saved", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("quota"); } });
    const fetchMock = mockUpload().mockResolvedValueOnce(Response.json({ ok: true, kindSpreadsheetId: "kind" }));
    const result = await persistIssuedDocPdfAndSheet(options);
    expect(result.ok).toBe(true);
    expect(result.kindError).toContain("ไม่ต้องบันทึกซ้ำ");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(["offline", "gateway", "invalid"])("keeps the PDF for an uncertain result (%s)", async (failure) => {
    const fetchMock = mockUpload();
    if (failure === "offline") fetchMock.mockRejectedValueOnce(new Error("offline"));
    else fetchMock.mockResolvedValueOnce(new Response("not JSON", { status: failure === "gateway" ? 502 : 200 }));
    const result = await persistIssuedDocPdfAndSheet(options);
    expect(result.error).toContain("ตรวจสอบชีตหลัก");
    expect(fetchMock).toHaveBeenCalledTimes(2);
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
