export const HOME_IMPORT_SESSION_KEY = "lnwcost:home-import-queue";

export type HomeImportStackSource = "upload" | "quick-compare";

export type HomeImportStackRecord = {
  id: string;
  queueIds: string[];
  groupName: string;
  source: HomeImportStackSource;
  /** Transient — stripped on session save; expands panel once when stack is first created */
  expandOnMount?: boolean;
};

export type HomeImportSession = {
  stacks: HomeImportStackRecord[];
};

function newStackId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `import-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createImportStack(
  queueIds: string[],
  groupName = "",
  source: HomeImportStackSource = "upload",
): HomeImportStackRecord {
  return { id: newStackId(), queueIds, groupName, source, expandOnMount: true };
}

function parseStackSource(value: unknown): HomeImportStackSource {
  return value === "quick-compare" ? "quick-compare" : "upload";
}

function parseStackRecord(value: unknown): HomeImportStackRecord | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { id?: unknown; queueIds?: unknown; groupName?: unknown; source?: unknown };
  const queueIds = Array.isArray(record.queueIds)
    ? record.queueIds.filter((id): id is string => typeof id === "string")
    : [];
  if (queueIds.length === 0) return null;
  const id = typeof record.id === "string" && record.id.length > 0 ? record.id : newStackId();
  const groupName = typeof record.groupName === "string" ? record.groupName : "";
  const source = parseStackSource(record.source);
  return { id, queueIds, groupName, source };
}

export function parseHomeImportSession(raw: string | null): HomeImportSession {
  if (!raw) return { stacks: [] };
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      const queueIds = parsed.filter((id): id is string => typeof id === "string");
      if (queueIds.length === 0) return { stacks: [] };
      return { stacks: [createImportStack(queueIds)] };
    }
    if (parsed && typeof parsed === "object") {
      const record = parsed as { stacks?: unknown; queueIds?: unknown; groupName?: unknown };
      if (Array.isArray(record.stacks)) {
        const stacks = record.stacks
          .map((stack) => parseStackRecord(stack))
          .filter((stack): stack is HomeImportStackRecord => stack !== null);
        return { stacks };
      }
      const queueIds = Array.isArray(record.queueIds)
        ? record.queueIds.filter((id): id is string => typeof id === "string")
        : [];
      if (queueIds.length === 0) return { stacks: [] };
      const groupName = typeof record.groupName === "string" ? record.groupName : "";
      return { stacks: [createImportStack(queueIds, groupName)] };
    }
  } catch {
    /* ignore corrupt session */
  }
  return { stacks: [] };
}

export function clearHomeImportSessionStorage(): void {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.removeItem(HOME_IMPORT_SESSION_KEY);
}

export function serializeHomeImportSession(session: HomeImportSession): string | null {
  const stacks = session.stacks
    .filter((stack) => stack.queueIds.length > 0)
    .map((stack) => {
      const copy = { ...stack };
      delete copy.expandOnMount;
      return copy;
    });
  if (stacks.length === 0) return null;
  return JSON.stringify({ stacks });
}