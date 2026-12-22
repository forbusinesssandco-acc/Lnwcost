import { describe, expect, it } from "vitest";
import { resolveMarkedFolderId } from "@/lib/drive/resolve-marked-folder";

describe("resolveMarkedFolderId", () => {
  const folders = [
    { id: "f-po", name: "PO 2568", kind: "po" },
    { id: "f-pqt", name: "ใบเสนอราคาผู้ใช้", kind: "pqt" },
  ];

  it("prefers remembered folder id when still live", () => {
    expect(resolveMarkedFolderId(folders, "po", "f-po", "ใบสั่งซื้อผู้ใช้")).toBe("f-po");
  });

  it("matches lnwcostKind after rename when local cache is stale", () => {
    expect(resolveMarkedFolderId(folders, "po", "gone-id", "ใบสั่งซื้อผู้ใช้")).toBe("f-po");
  });

  it("falls back to default title only when kind is missing", () => {
    const legacy = [{ id: "f-old", name: "ใบสั่งซื้อผู้ใช้" }];
    expect(resolveMarkedFolderId(legacy, "po", "", "ใบสั่งซื้อผู้ใช้")).toBe("f-old");
  });
});