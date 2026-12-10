import { describe, expect, it } from "vitest";
import { chooseIssuedKindSpreadsheetId } from "@/lib/sheets/issued-kind-spreadsheet";

describe("chooseIssuedKindSpreadsheetId", () => {
  it("keeps a live remembered id over the property mark", () => {
    expect(
      chooseIssuedKindSpreadsheetId({
        preferredId: "sheet-live",
        preferredLive: true,
        markedId: "sheet-marked",
      }),
    ).toBe("sheet-live");
  });

  it("uses the property mark when the remembered id is dead", () => {
    expect(
      chooseIssuedKindSpreadsheetId({
        preferredId: "sheet-dead",
        preferredLive: false,
        markedId: "sheet-marked",
      }),
    ).toBe("sheet-marked");
  });

  it("creates when neither id is usable", () => {
    expect(
      chooseIssuedKindSpreadsheetId({ preferredId: "  ", preferredLive: false, markedId: "" }),
    ).toBeNull();
  });
});
