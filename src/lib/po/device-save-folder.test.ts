import { describe, expect, it } from "vitest";
import {
  deviceFolderFromPickedFiles,
  deviceSaveFolderCaption,
  deviceSaveFolderDisplay,
  deviceWriteFolderPath,
} from "@/lib/po/device-save-folder";

describe("deviceSaveFolderCaption", () => {
  it("falls back to the browser download folder when no name is stored", () => {
    expect(deviceSaveFolderCaption("")).toBe("โฟลเดอร์ดาวน์โหลดของเบราว์เซอร์");
    expect(deviceSaveFolderCaption("", "C:\\Users\\chach\\Downloads")).toBe("C:\\Users\\chach\\Downloads");
    expect(deviceSaveFolderCaption("  เอกสาร  ")).toBe("เอกสาร");
    expect(deviceSaveFolderCaption("Downloads", "C:\\Users\\chach\\Downloads")).toBe(
      "C:\\Users\\chach\\Downloads",
    );
  });
});

describe("deviceSaveFolderDisplay", () => {
  it("prefers a stored full path over the folder leaf name", () => {
    expect(
      deviceSaveFolderDisplay(
        "C:\\Users\\chach\\OneDrive\\Documents\\ชัช",
        "ชัช",
        "C:\\Users\\chach\\Downloads",
      ),
    ).toBe("C:\\Users\\chach\\OneDrive\\Documents\\ชัช");
  });

  it("shows the machine download path when the folder name matches", () => {
    expect(deviceSaveFolderDisplay("", "Downloads", "C:\\Users\\chach\\Downloads")).toBe(
      "C:\\Users\\chach\\Downloads",
    );
  });
});

describe("deviceWriteFolderPath", () => {
  it("uses the shown download folder when no folder was picked", () => {
    expect(deviceWriteFolderPath("", "C:\\Users\\chach\\Downloads")).toBe("C:\\Users\\chach\\Downloads");
    expect(deviceWriteFolderPath("C:\\Users\\chach\\.grok", "C:\\Users\\chach\\Downloads")).toBe(
      "C:\\Users\\chach\\.grok",
    );
  });
});

describe("deviceFolderFromPickedFiles", () => {
  it("reads the folder name and Electron full path", () => {
    expect(
      deviceFolderFromPickedFiles([
        {
          name: "a.pdf",
          webkitRelativePath: "เอกสาร/งาน/a.pdf",
          path: "C:\\Users\\chach\\Desktop\\เอกสาร\\งาน\\a.pdf",
        },
      ]),
    ).toEqual({
      name: "เอกสาร",
      handle: null,
      path: "C:\\Users\\chach\\Desktop\\เอกสาร",
    });
  });
});
