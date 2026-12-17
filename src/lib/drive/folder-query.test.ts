import { describe, expect, it } from "vitest";
import { LNWCOST_MARKED_DRIVE_FOLDER_KINDS } from "@/constants/drive-folders";
import { lnwcostKindFoldersDriveQuery } from "@/lib/drive/files";

describe("lnwcostKindFoldersDriveQuery", () => {
  it("includes every marked kind with key and value (Drive appProperties requires both)", () => {
    const q = lnwcostKindFoldersDriveQuery();
    for (const kind of LNWCOST_MARKED_DRIVE_FOLDER_KINDS) {
      expect(q).toContain(`value='${kind}'`);
    }
    expect(q).not.toContain("key='lnwcostKind' }");
  });
});