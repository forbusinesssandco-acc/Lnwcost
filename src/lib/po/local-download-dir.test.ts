import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { expandEnvPath, findLocalFolderByName, parseRegExpandValue } from "@/lib/po/local-download-dir";

describe("local download dir parsers", () => {
  it("reads the Windows Downloads registry value and expands the profile path", () => {
    const output = [
      "",
      "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders",
      "    {374DE290-123F-4565-9164-39C4925E467B}    REG_EXPAND_SZ    %USERPROFILE%\\Downloads",
      "",
    ].join("\n");
    expect(parseRegExpandValue(output)).toBe("%USERPROFILE%\\Downloads");
    expect(expandEnvPath("%USERPROFILE%\\Downloads", { USERPROFILE: "C:\\Users\\chach" })).toBe(
      "C:\\Users\\chach\\Downloads",
    );
  });
});

describe("findLocalFolderByName", () => {
  it("returns the full path of a nested folder with that name", () => {
    const root = mkdtempSync(join(tmpdir(), "lnwcost-folder-"));
    const nested = join(root, "OneDrive", "Documents", "งานยี่");
    try {
      mkdirSync(nested, { recursive: true });
      expect(findLocalFolderByName("งานยี่", [root])).toBe(nested);
      const users = join(root, "Users");
      const pub = join(users, "Public");
      mkdirSync(pub, { recursive: true });
      expect(findLocalFolderByName("Public", [users])).toBe(pub);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
