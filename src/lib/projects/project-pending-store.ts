import { DEFAULT_PROJECT_MARKUP_PCT } from "@/constants/projects";

export type PendingProject = {
  title: string;
  markupPct: number;
};

type PendingProjectSnapshot = {
  version: 1;
  projects: PendingProject[];
};

const STORAGE_PREFIX = "lnwcost:pending-projects:";

export function pendingProjectsStorageKey(accountId: string, spreadsheetId: string): string {
  const account = accountId.trim() || "local";
  return `${STORAGE_PREFIX}${account}:${spreadsheetId.trim()}`;
}

function readSnapshot(accountId: string, spreadsheetId: string): PendingProjectSnapshot {
  if (typeof window === "undefined" || !spreadsheetId.trim()) return { version: 1, projects: [] };
  try {
    const raw = localStorage.getItem(pendingProjectsStorageKey(accountId, spreadsheetId));
    if (!raw) return { version: 1, projects: [] };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { version: 1, projects: [] };
    const snap = parsed as Record<string, unknown>;
    if (snap.version !== 1 || !Array.isArray(snap.projects)) return { version: 1, projects: [] };
    const projects = snap.projects.filter((row): row is PendingProject => {
      if (!row || typeof row !== "object") return false;
      const entry = row as Record<string, unknown>;
      return typeof entry.title === "string" && typeof entry.markupPct === "number";
    });
    return { version: 1, projects };
  } catch {
    return { version: 1, projects: [] };
  }
}

function writeSnapshot(accountId: string, spreadsheetId: string, snapshot: PendingProjectSnapshot): string | null {
  if (typeof window === "undefined" || !spreadsheetId.trim()) return "ยังไม่ได้เชื่อมชีต";
  try {
    localStorage.setItem(pendingProjectsStorageKey(accountId, spreadsheetId), JSON.stringify(snapshot));
    return null;
  } catch {
    return "บันทึกโปรเจกต์ชั่วคราวไม่สำเร็จ";
  }
}

export function readPendingProjects(accountId: string, spreadsheetId: string): PendingProject[] {
  return readSnapshot(accountId, spreadsheetId).projects;
}

export function isPendingProject(accountId: string, spreadsheetId: string, title: string): boolean {
  const trimmed = title.trim();
  return readPendingProjects(accountId, spreadsheetId).some((row) => row.title === trimmed);
}

export function addPendingProject(
  accountId: string,
  spreadsheetId: string,
  project: { title: string; markupPct?: number },
): string | null {
  const trimmed = project.title.trim();
  if (!trimmed) return "ใส่ชื่อโปรเจกต์";
  const snapshot = readSnapshot(accountId, spreadsheetId);
  if (snapshot.projects.some((row) => row.title === trimmed)) return "มีโปรเจกต์นี้ในรายการแล้ว";
  snapshot.projects.push({
    title: trimmed,
    markupPct: project.markupPct ?? DEFAULT_PROJECT_MARKUP_PCT,
  });
  return writeSnapshot(accountId, spreadsheetId, snapshot);
}

export function renamePendingProject(
  accountId: string,
  spreadsheetId: string,
  title: string,
  nextTitle: string,
): string | null {
  const from = title.trim();
  const to = nextTitle.trim();
  if (!to) return "ใส่ชื่อโปรเจกต์";
  const snapshot = readSnapshot(accountId, spreadsheetId);
  const row = snapshot.projects.find((entry) => entry.title === from);
  if (!row) return "ไม่พบโปรเจกต์";
  if (from !== to && snapshot.projects.some((entry) => entry.title === to)) return "มีโปรเจกต์นี้ในรายการแล้ว";
  row.title = to;
  return writeSnapshot(accountId, spreadsheetId, snapshot);
}

export function removePendingProject(accountId: string, spreadsheetId: string, title: string): void {
  const trimmed = title.trim();
  const snapshot = readSnapshot(accountId, spreadsheetId);
  snapshot.projects = snapshot.projects.filter((row) => row.title !== trimmed);
  writeSnapshot(accountId, spreadsheetId, snapshot);
}