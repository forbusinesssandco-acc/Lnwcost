import { describe, expect, it } from "vitest";
import { driveFileIdFromUrl, driveFolderIdFromUrl } from "@/lib/drive/files";

describe("driveFileIdFromUrl", () => {
  it("parses /file/d/ links", () => {
    expect(driveFileIdFromUrl("https://drive.google.com/file/d/abc123_XYZ/view")).toBe("abc123_XYZ");
  });

  it("parses ?id= links", () => {
    expect(driveFileIdFromUrl("https://drive.google.com/open?id=foo-bar_99")).toBe("foo-bar_99");
  });

  it("rejects non-Drive schemes", () => {
    expect(driveFileIdFromUrl("javascript:alert(1)//drive.google.com/file/d/abc123_XYZ")).toBeNull();
  });
});

describe("driveFolderIdFromUrl", () => {
  it("parses /folders/ links", () => {
    expect(driveFolderIdFromUrl("https://drive.google.com/drive/folders/abc_folder-1")).toBe("abc_folder-1");
  });
});