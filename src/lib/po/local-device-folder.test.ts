import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isSafeIssuedPdfFileName,
  resolvedLocalFolder,
  writePdfToLocalFolder,
} from "@/lib/po/local-device-folder";

describe("local device folder write", () => {
  it("accepts a plain PDF name and an existing folder", () => {
    const dir = mkdtempSync(join(tmpdir(), "lnwcost-pdf-"));
    try {
      expect(isSafeIssuedPdfFileName("PO691222-03.pdf")).toBe(true);
      expect(isSafeIssuedPdfFileName("..\\x.pdf")).toBe(false);
      expect(resolvedLocalFolder(dir)).toBe(dir);
      const written = writePdfToLocalFolder(dir, "PO691222-03.pdf", new Uint8Array([0x25, 0x50, 0x44, 0x46]));
      expect(readFileSync(written).subarray(0, 4).toString()).toBe("%PDF");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("compiles the Windows folder picker on Windows PowerShell", { timeout: 30_000 }, () => {
    if (process.platform !== "win32") return;
    const stdout = execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-STA",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        join(process.cwd(), "scripts", "pick-windows-folder.ps1"),
        "-CompileOnly",
      ],
      { encoding: "utf8" },
    );
    expect(stdout.trim()).toBe("ok:2");
  });
});
