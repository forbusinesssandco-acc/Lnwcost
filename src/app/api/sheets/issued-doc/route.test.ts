import { expect, it, vi } from "vitest";
import { POST } from "./route";
import { mirrorIssuedKindSpreadsheet, syncIssuedSalesDocument } from "@/lib/issued-doc";

vi.mock("@/lib/security/guard", () => ({
  guardRequest: () => ({ requestId: "test" }),
  logDone: vi.fn(),
}));
vi.mock("@/lib/security/require-legal", () => ({
  requireSessionForApp: async () => ({ sub: "test", accessToken: "mock" }),
}));
vi.mock("@/lib/issued-doc", async () => ({
  ...await import("@/lib/sheets/issued-doc-post-schema"),
  buildIssuedSalesDocRecords: () => ({ document: { doc_id: "po-id" } }),
  syncIssuedSalesDocument: vi.fn(),
  mirrorIssuedKindSpreadsheet: vi.fn(),
}));

function request() {
  return new Request("http://localhost/api/sheets/issued-doc", {
    method: "POST",
    body: JSON.stringify({
      spreadsheetId: "mock-main-sheet-123456789",
      document: {
        companyId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        kind: "po", docNumber: "PO-01", docDate: "2026-12-08", includeVat: true,
        partyName: "Supplier", partyAddress: "", partyTaxId: "", partyPhone: "", partyEmail: "",
        companyName: "Company", companyAddress: "", companyTaxId: "", companyPhone: "", companyEmail: "",
        buyerName: "Buyer",
        lines: [{ id: "line-1", description: "Item", quantity: "1", unit: "pcs", unitPrice: "100", discount: "0" }],
      },
    }),
  });
}

it("confirms the main write even when the kind sheet is unavailable", async () => {
  vi.mocked(syncIssuedSalesDocument).mockResolvedValueOnce({ ok: true });
  vi.mocked(mirrorIssuedKindSpreadsheet).mockRejectedValueOnce(new Error("unavailable"));
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    ok: true, salesDocId: "po-id", kindError: expect.stringContaining("ชีตหลักแล้ว"),
  });
});

it("allows rollback only for a confirmed rejection of the main write", async () => {
  vi.mocked(syncIssuedSalesDocument).mockResolvedValueOnce({ ok: false, status: 403 });
  const response = await POST(request());
  expect(response.status).toBe(403);
  expect(await response.json()).toMatchObject({ mainSaved: false });
});
