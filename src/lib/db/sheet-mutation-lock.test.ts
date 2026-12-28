import { expect, it, vi } from "vitest";

const owners = new Map<string, string>();
const sql = vi.fn(async (parts: TemplateStringsArray, ...values: unknown[]) => {
  const query = parts.join(" ");
  if (query.includes("CREATE TABLE")) return [];
  const sheetId = String(values[0]);
  const ownerId = String(values[1]);
  if (query.includes("INSERT INTO")) {
    if (owners.has(sheetId)) return [];
    owners.set(sheetId, ownerId);
    return [{ owner_id: ownerId }];
  }
  if (query.includes("DELETE FROM") && owners.get(sheetId) === ownerId) owners.delete(sheetId);
  return [];
});
vi.mock("@/lib/db/client", () => ({ getSql: () => sql }));

import { withSheetMutationLock } from "./sheet-mutation-lock";

it("serializes mutations for the same spreadsheet across callers", async () => {
  const order: string[] = [];
  await Promise.all([
    withSheetMutationLock("sheet", async () => {
      order.push("first-start");
      await new Promise((resolve) => setTimeout(resolve, 20));
      order.push("first-end");
    }),
    withSheetMutationLock("sheet", async () => { order.push("second"); }),
  ]);
  expect(order).toEqual(["first-start", "first-end", "second"]);
  expect(owners.size).toBe(0);
});
