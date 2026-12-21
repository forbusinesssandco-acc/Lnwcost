import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  deleteSheetTrashFromServer,
  insertSheetTrashEntry,
  listSheetTrashFromServer,
  sheetTrashServerEnabled,
} from "@/lib/db/sheet-trash";

function loadDatabaseUrl(): string {
  for (const file of [".env.local", ".env"]) {
    const path = resolve(process.cwd(), file);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
      const m = line.match(/^DATABASE_URL=(.*)$/);
      if (m) return m[1].replace(/^["']|["']$/g, "").trim();
    }
  }
  return process.env.DATABASE_URL?.trim() ?? "";
}

const url = loadDatabaseUrl();
const run = url ? describe : describe.skip;

run("sheet_trash Neon integration", () => {
  const googleSub = `vitest-${Date.now()}`;
  let trashId: string | null = null;

  beforeAll(() => {
    process.env.DATABASE_URL = url;
  });

  afterAll(async () => {
    if (trashId) await deleteSheetTrashFromServer(googleSub, trashId);
  });

  it("is configured when DATABASE_URL is set", () => {
    expect(sheetTrashServerEnabled()).toBe(true);
  });

  it("round-trips insert and list", async () => {
    trashId = await insertSheetTrashEntry({
      googleSub,
      spreadsheetId: "sheet-vitest",
      snapshot: {
        docIds: ["doc-vitest"],
        tabs: {
          quotes_and_bills: [{ doc_id: "doc-vitest", supplier_name: "Vitest" }],
        },
        purchaseFolderIds: [],
      },
      driveFileIds: [],
    });
    expect(trashId).toBeTruthy();
    const items = await listSheetTrashFromServer(googleSub);
    expect(items.some((row) => row.id === trashId)).toBe(true);
    expect(items.find((row) => row.id === trashId)?.supplierName).toBe("Vitest");
  }, 30_000); // Neon ตื่นจากพักเกิน 5 วินาทีได้
});