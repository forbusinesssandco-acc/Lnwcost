import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addPendingProject,
  isPendingProject,
  readPendingProjects,
  removePendingProject,
  renamePendingProject,
} from "@/lib/projects/project-pending-store";

describe("project pending store", () => {
  const account = "acct";
  const sheet = "spreadsheet-id-012345678901234567";
  const memory = new Map<string, string>();

  beforeEach(() => {
    memory.clear();
    vi.stubGlobal("window", { localStorage: undefined as unknown as Storage });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => {
        memory.set(key, value);
      },
      removeItem: (key: string) => {
        memory.delete(key);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("adds and removes pending projects", () => {
    expect(addPendingProject(account, sheet, { title: "ทดสอบ" })).toBeNull();
    expect(isPendingProject(account, sheet, "ทดสอบ")).toBe(true);
    expect(readPendingProjects(account, sheet)).toHaveLength(1);
    removePendingProject(account, sheet, "ทดสอบ");
    expect(isPendingProject(account, sheet, "ทดสอบ")).toBe(false);
  });

  it("renames a pending project", () => {
    expect(addPendingProject(account, sheet, { title: "เดิม" })).toBeNull();
    expect(renamePendingProject(account, sheet, "เดิม", "ใหม่")).toBeNull();
    expect(isPendingProject(account, sheet, "ใหม่")).toBe(true);
    expect(isPendingProject(account, sheet, "เดิม")).toBe(false);
  });
});