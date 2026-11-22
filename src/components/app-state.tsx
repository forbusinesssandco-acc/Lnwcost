"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { isAnydocFileName } from "@/lib/anydoc/formats-client";
import { fillDraftFromAnydoc } from "@/lib/anydoc/ingest-document";
import { draftToPricing } from "@/lib/draft";
import { bufferToBase64 } from "@/lib/hash";
import { deleteQueueItem, listQueue, putQueueItem, queueId, type QueueRecord } from "@/lib/offline/db";
import { priceBill } from "@/lib/pricing-engine";
import type { AiConsent } from "@/types/procurement";
import { EMPTY_CONSENT } from "@/types/procurement";

interface SessionState {
  ready: boolean;
  configured: boolean;
  dbConfigured: boolean;
  sub: string;
  email: string;
  name: string;
  spreadsheetId: string;
}

interface Prefs {
  consent: AiConsent;
}

interface QueueState {
  key: string;
  items: QueueRecord[];
  localCount: number;
}

interface AppValue {
  ready: boolean;
  configured: boolean;
  signedIn: boolean;
  accountId: string;
  email: string;
  name: string;
  online: boolean;
  consent: AiConsent;
  setConsent: (consent: AiConsent) => void;
  spreadsheetId: string;
  setSpreadsheetId: (id: string) => void;
  items: QueueRecord[];
  refreshQueue: () => Promise<void>;
  localCount: number;
  moveLocalQueue: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AppContext = createContext<AppValue | null>(null);
const EMPTY_PREFS: Prefs = { consent: EMPTY_CONSENT };
const serverSession: SessionState = {
  ready: false,
  configured: false,
  dbConfigured: false,
  sub: "",
  email: "",
  name: "",
  spreadsheetId: "",
};

type Listener = () => void;

let sessionState = serverSession;
const sessionListeners = new Set<Listener>();
let sessionRequest: Promise<void> | null = null;

function emit(listeners: Set<Listener>) {
  listeners.forEach((listener) => listener());
}

function loadSession(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!sessionRequest) {
    sessionRequest = fetch("/api/auth/session")
      .then((response) => response.json())
      .then(
        async (data: {
          configured?: boolean;
          dbConfigured?: boolean;
          user?: { sub: string; email: string; name: string; spreadsheetId?: string | null } | null;
        }) => {
          const sub = data.user?.sub ?? "";
          const dbConfigured = Boolean(data.dbConfigured);
          let spreadsheetId = data.user?.spreadsheetId?.trim() ?? "";
          if (sub && dbConfigured && !spreadsheetId) {
            const legacy = localStorage.getItem(`lnwcost:sheet:${sub}`) ?? "";
            if (legacy) {
              const response = await fetch("/api/user/spreadsheet", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ spreadsheetId: legacy }),
              });
              if (response.ok) {
                spreadsheetId = legacy;
                localStorage.removeItem(`lnwcost:sheet:${sub}`);
              }
            }
          } else if (sub && !dbConfigured) {
            spreadsheetId = localStorage.getItem(`lnwcost:sheet:${sub}`) ?? spreadsheetId;
          }
          sessionState = {
            ready: true,
            configured: Boolean(data.configured),
            dbConfigured,
            sub,
            email: data.user?.email ?? "",
            name: data.user?.name ?? "",
            spreadsheetId,
          };
          emit(sessionListeners);
        },
      )
      .catch(() => {
        sessionState = { ...serverSession, ready: true };
        emit(sessionListeners);
      });
  }
  return sessionRequest;
}

function subscribeSession(listener: Listener) {
  sessionListeners.add(listener);
  void loadSession();
  return () => sessionListeners.delete(listener);
}

async function refreshSession() {
  sessionRequest = null;
  await loadSession();
}

const prefCache = new Map<string, Prefs>();
const prefListeners = new Set<Listener>();

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function prefsFor(accountId: string): Prefs {
  const cached = prefCache.get(accountId);
  if (cached) return cached;
  if (typeof window === "undefined") return EMPTY_PREFS;
  const next = {
    consent: readJson<AiConsent>(`lnwcost:consent:${accountId}`, EMPTY_CONSENT),
  };
  prefCache.set(accountId, next);
  return next;
}

function subscribePrefs(listener: Listener) {
  prefListeners.add(listener);
  return () => prefListeners.delete(listener);
}

function writePrefs(accountId: string, next: Prefs) {
  prefCache.set(accountId, next);
  localStorage.setItem(`lnwcost:consent:${accountId}`, JSON.stringify(next.consent));
  emit(prefListeners);
}

function setSpreadsheetIdForSession(sheet: string) {
  sessionState = { ...sessionState, spreadsheetId: sheet };
  emit(sessionListeners);
  const accountId = sessionState.sub || "__local__";
  if (!sessionState.dbConfigured && sessionState.sub) {
    if (sheet) localStorage.setItem(`lnwcost:sheet:${accountId}`, sheet);
    else localStorage.removeItem(`lnwcost:sheet:${accountId}`);
  }
  if (sessionState.dbConfigured && sessionState.sub && sheet) {
    void fetch("/api/user/spreadsheet", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spreadsheetId: sheet }),
    });
  }
}

let queueState: QueueState = { key: "", items: [], localCount: 0 };
const queueListeners = new Set<Listener>();

async function refreshQueue(accountId: string, signedIn: boolean) {
  const [own, local] = await Promise.all([
    listQueue(accountId),
    signedIn ? listQueue("__local__") : Promise.resolve([] as QueueRecord[]),
  ]);
  queueState = {
    key: accountId,
    items: own.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
    localCount: local.length,
  };
  emit(queueListeners);
}

function subscribeQueue(listener: Listener) {
  queueListeners.add(listener);
  return () => queueListeners.delete(listener);
}

function subscribeOnline(listener: Listener) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

async function syncDraft(spreadsheetId: string, draft: QueueRecord["draft"]): Promise<{ ok: boolean; error?: string }> {
  const response = await fetch("/api/sheets/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spreadsheetId, draft }),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) return { ok: false, error: data.error ?? "ซิงก์ไม่สำเร็จ" };
  return { ok: true };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const session = useSyncExternalStore(subscribeSession, () => sessionState, () => serverSession);
  const accountId = session.sub || "__local__";
  const prefs = useSyncExternalStore(subscribePrefs, () => prefsFor(accountId), () => EMPTY_PREFS);
  const queue = useSyncExternalStore(subscribeQueue, () => queueState, () => queueState);
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const visibleQueue = queue.key === accountId ? queue : { key: accountId, items: [], localCount: 0 };

  useEffect(() => {
    void refreshQueue(accountId, Boolean(session.sub));
  }, [accountId, session.sub]);

  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    void (async () => {
      const queued = await listQueue(accountId);
      let changed = false;
      for (const item of queued) {
        if (cancelled || !item.blob || item.draft.lines.length > 0) continue;
        if (!isAnydocFileName(item.fileName) || !item.draft.note.includes("ออฟไลน์")) continue;
        const draft = { ...item.draft, lines: [...item.draft.lines] };
        await fillDraftFromAnydoc(draft, await item.blob.arrayBuffer(), item.fileName, true);
        if (cancelled) return;
        await putQueueItem({ ...item, draft, updatedAt: new Date().toISOString() });
        changed = true;
      }
      if (!cancelled && changed) await refreshQueue(accountId, Boolean(session.sub));
    })();
    return () => {
      cancelled = true;
    };
  }, [accountId, online, session.sub]);

  useEffect(() => {
    if (!online || !session.sub || !session.spreadsheetId) return;
    let cancelled = false;
    void (async () => {
      const queued = await listQueue(accountId);
      let changed = false;
      for (const item of queued) {
        if (cancelled || item.status !== "queued") continue;
        let draft = item.draft;
        let dirty = false;
        if (item.blob && draft.lines.length === 0 && item.mimeType.startsWith("image/") && prefs.consent.ocr && !item.error) {
          const bytes = await item.blob.arrayBuffer();
          const response = await fetch("/api/extract", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              consent: { ocr: true },
              mediaType: "image/jpeg",
              dataBase64: bufferToBase64(bytes),
            }),
          });
          const data = (await response.json().catch(() => ({}))) as {
            error?: string;
            supplierName?: string;
            docType?: string;
            docNumber?: string;
            vatMode?: "inclusive" | "exclusive" | "none";
            billDiscount?: string;
            statedTotal?: string;
            lines?: { name: string; quantity: string; unit: string; amount: string; freeQuantity?: string }[];
          };
          if (!response.ok) {
            await putQueueItem({ ...item, error: data.error ?? "อ่านรูปไม่สำเร็จ", updatedAt: new Date().toISOString() });
            changed = true;
            continue;
          }
          dirty = true;
          draft = {
            ...draft,
            supplierName: draft.supplierName || data.supplierName || "",
            docType: data.docType === "quote" ? "quote" : draft.docType,
            docNumber: data.docNumber || draft.docNumber,
            vatMode: data.vatMode || draft.vatMode,
            billDiscount: data.billDiscount || draft.billDiscount,
            statedTotal: data.statedTotal || draft.statedTotal,
            lines: (data.lines ?? []).map((line, index) => ({
              rowId: `ocr-${index + 1}`,
              name: line.name,
              quantity: line.quantity || "0",
              unit: line.unit || "หน่วย",
              amount: String(line.amount ?? "0").replace(/,/g, ""),
              freeQuantity: line.freeQuantity || "0",
              isFreeGift: false,
            })),
          };
        }
        const pricing = priceBill(draftToPricing(draft));
        if (!pricing.canSync || !draft.supplierName.trim()) {
          if (dirty) {
            await putQueueItem({ ...item, draft, updatedAt: new Date().toISOString() });
            changed = true;
          }
          continue;
        }
        const result = await syncDraft(session.spreadsheetId, draft);
        if (cancelled) return;
        await putQueueItem({
          ...item,
          draft,
          status: result.ok ? "synced" : "failed",
          blob: result.ok ? undefined : item.blob,
          error: result.error,
          updatedAt: new Date().toISOString(),
        });
        changed = true;
      }
      if (!cancelled && changed) await refreshQueue(accountId, true);
    })();
    return () => {
      cancelled = true;
    };
  }, [accountId, online, prefs.consent.ocr, session.spreadsheetId, session.sub]);

  const value = useMemo<AppValue>(
    () => ({
      ready: session.ready,
      configured: session.configured,
      signedIn: Boolean(session.sub),
      accountId,
      email: session.email,
      name: session.name,
      online,
      consent: prefs.consent,
      setConsent: (consent) => writePrefs(accountId, { ...prefsFor(accountId), consent }),
      spreadsheetId: session.spreadsheetId,
      setSpreadsheetId: setSpreadsheetIdForSession,
      items: visibleQueue.items,
      refreshQueue: () => refreshQueue(accountId, Boolean(session.sub)),
      localCount: visibleQueue.localCount,
      moveLocalQueue: async () => {
        if (!session.sub) return;
        const local = await listQueue("__local__");
        for (const item of local) {
          const nextId = queueId(session.sub, item.hash);
          if (visibleQueue.items.some((row) => row.id === nextId)) continue;
          await putQueueItem({ ...item, id: nextId, accountId: session.sub, updatedAt: new Date().toISOString() });
          await deleteQueueItem(item.id);
        }
        await refreshQueue(session.sub, true);
      },
      refreshSession,
    }),
    [accountId, online, prefs.consent, session, visibleQueue.items, visibleQueue.localCount],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp ต้องอยู่ใน AppProvider");
  return value;
}
