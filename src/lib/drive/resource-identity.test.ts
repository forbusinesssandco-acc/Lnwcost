import { beforeEach, describe, expect, it, vi } from "vitest";
import { LNWCOST_MARKED_DRIVE_FOLDER_KINDS, PROJECT_DRIVE_FOLDER_KIND } from "@/constants/drive-folders";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import { KIND_SHEET_MARK } from "@/lib/sheets/google-sheets-client";
import { rememberSheet } from "@/lib/linked-sheets";
import { chooseIssuedKindSpreadsheetId } from "@/lib/sheets/issued-kind-spreadsheet";

describe("drive resource identity", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      store: {} as Record<string, string>,
      getItem(key: string) {
        return this.store[key] ?? null;
      },
      setItem(key: string, value: string) {
        this.store[key] = value;
      },
    });
    vi.stubGlobal("window", { dispatchEvent: vi.fn() });
  });

  it("marks every listed folder kind including project", () => {
    expect(LNWCOST_MARKED_DRIVE_FOLDER_KINDS).toContain(PROJECT_DRIVE_FOLDER_KIND);
    expect(LNWCOST_MARKED_DRIVE_FOLDER_KINDS).toContain("supplier_quote");
    for (const kind of ISSUED_DOC_KINDS) {
      expect(LNWCOST_MARKED_DRIVE_FOLDER_KINDS).toContain(kind);
    }
  });

  it("uses spreadsheet file id for linked main workbook after rename", () => {
    const sheets = rememberSheet("acct", { id: "sheet-abc", title: "ฐานข้อมูลรวม" });
    const renamed = rememberSheet("acct", { id: "sheet-abc", title: "ข้อมูลจัดซื้อ 2568" });
    expect(renamed[0]?.id).toBe("sheet-abc");
    expect(sheets[0]?.id).toBe("sheet-abc");
  });

  it("prefers live spreadsheet id then lnwcostSheetKind file", () => {
    expect(KIND_SHEET_MARK).toBe("lnwcostSheetKind");
    expect(
      chooseIssuedKindSpreadsheetId({
        preferredId: "user-pick",
        preferredLive: true,
        markedId: "marked-file",
      }),
    ).toBe("user-pick");
    expect(
      chooseIssuedKindSpreadsheetId({
        preferredId: "dead-id",
        preferredLive: false,
        markedId: "marked-file",
      }),
    ).toBe("marked-file");
  });
});