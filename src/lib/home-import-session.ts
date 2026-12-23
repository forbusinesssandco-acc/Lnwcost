import { draftHasIssuableLines } from "@/lib/quote-data-key";
import type { DraftDocument } from "@/types/procurement";

export const HOME_IMPORT_SESSION_KEY = "lnwcost:home-import-queue";

export function homeImportSessionStorageKey(accountId: string): string {
  const id = accountId.trim() || "__local__";
  return `${HOME_IMPORT_SESSION_KEY}:${id}`;
}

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
  /** คิวที่ผู้ใช้นำออกจากหน้าหลักแล้ว (ข้อมูลในชีตยังอยู่) — ห้ามกู้คืนอัตโนมัติ */
  hiddenQueueIds?: string[];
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

/** คิวที่ยังไม่อยู่ในกลุ่มใด — กันสร้างกลุ่มซ้ำหลัง hydrate กู้จากคิว */
export function unassignedImportQueueIds(
  stacks: readonly HomeImportStackRecord[],
  queueIds: readonly string[],
): string[] {
  const taken = new Set(stacks.flatMap((stack) => stack.queueIds));
  return queueIds.filter((id) => id && !taken.has(id));
}

/** คิวหนึ่งรายการอยู่ได้กลุ่มเดียว — ตัดกลุ่มที่ซ้ำจาก session เก่า */
export function dedupeImportStacks(stacks: HomeImportStackRecord[]): HomeImportStackRecord[] {
  const seen = new Set<string>();
  const out: HomeImportStackRecord[] = [];
  for (const stack of stacks) {
    const queueIds = stack.queueIds.filter((id) => {
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    if (queueIds.length === 0) continue;
    out.push(queueIds.length === stack.queueIds.length ? stack : { ...stack, queueIds });
  }
  return out;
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
        const hiddenRaw = (record as { hiddenQueueIds?: unknown }).hiddenQueueIds;
        const hiddenQueueIds = Array.isArray(hiddenRaw)
          ? hiddenRaw.filter((id): id is string => typeof id === "string")
          : undefined;
        return { stacks, hiddenQueueIds };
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

export type ImportStackHealItem = {
  id: string;
  fileName: string;
  draft: DraftDocument;
};

/** ถ้ามีสำเนาชื่อไฟล์เดียวกันที่อ่านรายการได้แล้ว — ชี้กลุ่มไปที่สำเนนนั้นแทนการ์ดที่ว่าง */
export function healImportStackQueueIds(
  stacks: HomeImportStackRecord[],
  items: ImportStackHealItem[],
): HomeImportStackRecord[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const issuableIdByFile = new Map<string, string>();
  for (const item of items) {
    if (!draftHasIssuableLines(item.draft)) continue;
    const key = item.fileName.trim().toLowerCase();
    if (!key || issuableIdByFile.has(key)) continue;
    issuableIdByFile.set(key, item.id);
  }
  return stacks
    .map((stack) => {
      const nextIds: string[] = [];
      const seen = new Set<string>();
      for (const id of stack.queueIds) {
        const row = byId.get(id);
        if (!row) continue;
        let useId = id;
        if (!draftHasIssuableLines(row.draft)) {
          const better = issuableIdByFile.get(row.fileName.trim().toLowerCase());
          if (better) useId = better;
        }
        if (seen.has(useId)) continue;
        seen.add(useId);
        nextIds.push(useId);
      }
      return { ...stack, queueIds: nextIds };
    })
    .filter((stack) => stack.queueIds.length > 0);
}

/** ตัด id ที่ถูกลบจากคิวแล้วออกจากกลุ่มที่จำไว้ */
export function pruneImportStacks(
  stacks: HomeImportStackRecord[],
  existingQueueIds: Iterable<string>,
): HomeImportStackRecord[] {
  const existing = new Set(existingQueueIds);
  return stacks
    .map((stack) => ({
      ...stack,
      queueIds: stack.queueIds.filter((id) => existing.has(id)),
    }))
    .filter((stack) => stack.queueIds.length > 0);
}

/** กู้กลุ่มเมื่อ sessionStorage หายเท่านั้น — ไม่เติมกลุ่มใหม่ทับรายการที่ผู้ใช้จัดไว้แล้ว */
export function reconcileImportStacks(
  stacks: HomeImportStackRecord[],
  orphanQueueIds: string[],
  hiddenQueueIds: string[] = [],
): HomeImportStackRecord[] {
  if (stacks.length > 0) return stacks;
  const hidden = new Set(hiddenQueueIds);
  const orphans = orphanQueueIds.filter((id) => !hidden.has(id));
  if (orphans.length === 0) return stacks;
  return [createImportStack(orphans)];
}

/** จำนวนคิวที่หน้าหลักถือว่ารอบันทึก — ไม่นับรายการที่นำออกจากหน้าหลักแล้ว */
export function homePendingQueueCountFromSession(
  session: HomeImportSession,
  queueItemIds: Iterable<string>,
): number {
  const existing = new Set(queueItemIds);
  if (existing.size === 0) return 0;
  const hidden = (session.hiddenQueueIds ?? []).filter((id) => existing.has(id));
  const stacks = dedupeImportStacks(
    reconcileImportStacks(pruneImportStacks(session.stacks, existing), [...existing], hidden),
  );
  return stacks.reduce((sum, stack) => sum + stack.queueIds.length, 0);
}

export function countHomePendingQueueItems(
  accountId: string,
  queueItemIds: Iterable<string>,
): number {
  return homePendingQueueCountFromSession(readHomeImportSession(accountId), queueItemIds);
}

export function readHomeImportSession(accountId: string): HomeImportSession {
  const keyed = parseHomeImportSession(
    typeof sessionStorage === "undefined"
      ? null
      : sessionStorage.getItem(homeImportSessionStorageKey(accountId)),
  );
  if (keyed.stacks.length > 0 || (keyed.hiddenQueueIds?.length ?? 0) > 0) return keyed;
  if (typeof sessionStorage === "undefined") return { stacks: [] };
  const legacy = parseHomeImportSession(sessionStorage.getItem(HOME_IMPORT_SESSION_KEY));
  if (legacy.stacks.length === 0 && (legacy.hiddenQueueIds?.length ?? 0) === 0) return { stacks: [] };
  sessionStorage.removeItem(HOME_IMPORT_SESSION_KEY);
  return legacy;
}

export function writeHomeImportSession(accountId: string, session: HomeImportSession): void {
  if (typeof sessionStorage === "undefined") return;
  const key = homeImportSessionStorageKey(accountId);
  const payload = serializeHomeImportSession(session);
  if (payload === null) sessionStorage.removeItem(key);
  else sessionStorage.setItem(key, payload);
}

export function clearHomeImportSessionStorage(): void {
  if (typeof sessionStorage === "undefined") return;
  const drop: string[] = [];
  for (let i = 0; i < sessionStorage.length; i += 1) {
    const key = sessionStorage.key(i);
    if (key === HOME_IMPORT_SESSION_KEY || key?.startsWith(`${HOME_IMPORT_SESSION_KEY}:`)) drop.push(key);
  }
  for (const key of drop) sessionStorage.removeItem(key);
}

export function serializeHomeImportSession(session: HomeImportSession): string | null {
  const stacks = session.stacks
    .filter((stack) => stack.queueIds.length > 0)
    .map((stack) => {
      const copy = { ...stack };
      delete copy.expandOnMount;
      return copy;
    });
  const hiddenQueueIds = (session.hiddenQueueIds ?? []).filter(
    (id, index, list) => id && list.indexOf(id) === index,
  );
  if (stacks.length === 0 && hiddenQueueIds.length === 0) return null;
  return JSON.stringify({
    stacks,
    ...(hiddenQueueIds.length > 0 ? { hiddenQueueIds } : {}),
  });
}