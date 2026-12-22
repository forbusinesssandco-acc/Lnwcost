import { describe, expect, it } from "vitest";
import { issuedDocCancelDriveFileIds } from "@/lib/po/issued-doc-cancel-drive";

describe("issuedDocCancelDriveFileIds", () => {
  it("dedupes main pdf and attachment ids", () => {
    expect(
      issuedDocCancelDriveFileIds("main1234567890", [
        { driveFileId: "att1234567890" },
        { driveFileId: "main1234567890" },
      ]),
    ).toEqual(["main1234567890", "att1234567890"]);
  });
});