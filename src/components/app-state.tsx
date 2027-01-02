"use client";

import { createContext, Fragment, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { NoticeModal } from "@/components/notice-modal";
import { isAnydocFileName } from "@/lib/anydoc/formats-client";
import { fillDraftFromAnydoc } from "@/lib/anydoc/ingest-document";
import { assignDocumentFacts, readLine } from "@/lib/draft";
import { wipeClientDataOnLogout } from "@/lib/logged-out-client";
import { clearClientFetchCache } from "@/lib/sheets/client-fetch-cache";
import { setActiveCompanyAccount } from "@/lib/companies/account-db";
import { resetCompaniesBoot } from "@/lib/companies/store";
import { bufferToBase64 } from "@/lib/hash";
import { scheduleAfterPaint } from "@/lib/idle";
import { listQueue, putQueueItem, type QueueRecord } from "@/lib/offline/db";
import { mergeLocalQueueIntoAccount } from "@/lib/offline/merge-local-queue";
import { legalGateRequired } from "@/lib/legal/terms-acceptance-shared";
import type { AiConsent, DraftDocument } from "@/types/procurement";
import { EMPTY_CONSENT } from "@/types/procurement";

interface AccountChoice {
  sub: string;
  email: string;
  name: string;
}

interface SessionState {
  ready: boolean;
  configured: boolean;
  dbConfigured: boolean;
  visionConfigured: boolean;
  sub: string;
  email: string;
  name: string;
  spreadsheetId: string;
  accounts: AccountChoice[];
  legalRequiredVersion: string;
  legalAcceptedVersion: string;
}

interface Prefs {
  consent: AiConsent;
}

interface QueueState {
  key: string;
  items: QueueRecord[];
  localItems: QueueRecord[];
  localCount: number;
}

interface AppValue {
  ready: boolean;
  configured: boolean;
  visionConfigured: boolean;
  signedIn: boolean;
  /** คิวใน memory ตรงกับ accountId ปัจจุบันแล้ว (หลัง refreshQueue) */
  queueHydrated: boolean;
  accountId: string;
  email: string;
  name: string;
  online: boolean;
  consent: AiConsent;
  setConsent: (consent: AiConsent) => void;
  spreadsheetId: string;
  setSpreadsheetId: (id: string, options?: { alreadyConnected: boolean }) => void;
  items: QueueRecord[];
  refreshQueue: () => Promise<void>;
  localCount: number;
  localItems: QueueRecord[];
  moveLocalQueue: () => Promise<void>;
  refreshSession: () => Promise<void>;
  confirmLegalTerms: (acceptedVersion: string) => void;
  accounts: AccountChoice[];
  switchAccount: (sub: string) => Promise<string | null>;
  logout: () => Promise<boolean>;
  legalRequiredVersion: string;
  legalAcceptedVersion: string;
  legalTermsOk: boolean;
}

const AppContext = createContext<AppValue | null>(null);
const EMPTY_PREFS: Prefs = { consent: EMPTY_CONSENT };
const serverSession: SessionState = {
  ready: false,
  configured: false,
  dbConfigured: false,
  visionConfigured: false,
  sub: "",
  email: "",
  name: "",
  spreadsheetId: "",
  accounts: [],
  legalRequiredVersion: "",
  legalAcceptedVersion: "",
};

type Listener = () => void;

let sessionState = serverSession;
const sessionListeners = new Set<Listener>();
let sessionRequest: Promise<void> | null = null;
let sessionLoadId = 0;

function emit(listeners: Set<Listener>) {
  listeners.forEach((listener) => listener());
}

function loadSession(force = false): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (force) {
    sessionLoadId += 1;
    sessionRequest = null;
  }
  if (!sessionRequest) {
    const loadId = sessionLoadId;
    sessionRequest = (async () => {
      try {
        const response = await fetch("/api/auth/session");
        const data = (await response.json()) as {
          configured?: boolean;
          dbConfigured?: boolean;
          visionConfigured?: boolean;
          user?: { sub: string; email: string; name: string; spreadsheetId?: string | null } | null;
          accounts?: AccountChoice[];
          legal?: {
            requiredVersion?: string;
            acceptedVersion?: string | null;
          };
        };
        const sub = data.user?.sub ?? "";
        const dbConfigured = Boolean(data.dbConfigured);
        let spreadsheetId = data.user?.spreadsheetId?.trim() ?? "";
        if (sub && dbConfigured && !spreadsheetId) {
          const legacy = localStorage.getItem(`lnwcost:sheet:${sub}`) ?? "";
          if (legacy) {
            const sheetResponse = await fetch("/api/user/spreadsheet", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ spreadsheetId: legacy }),
            });
            if (loadId !== sessionLoadId) return;
            if (sheetResponse.ok) {
              spreadsheetId = legacy;
              localStorage.removeItem(`lnwcost:sheet:${sub}`);
            }
          }
        } else if (sub && !dbConfigured) {
          spreadsheetId = localStorage.getItem(`lnwcost:sheet:${sub}`) ?? spreadsheetId;
        }
        if (loadId !== sessionLoadId) return;
        if (sessionState.sub !== sub) resetCompaniesBoot();
        setActiveCompanyAccount(sub);
        sessionState = {
          ready: true,
          configured: Boolean(data.configured),
          dbConfigured,
          visionConfigured: Boolean(data.visionConfigured),
          sub,
          email: data.user?.email ?? "",
          name: data.user?.name ?? "",
          spreadsheetId,
          accounts: data.accounts ?? [],
          legalRequiredVersion: data.legal?.requiredVersion ?? "",
          legalAcceptedVersion: data.legal?.acceptedVersion ?? "",
        };
        emit(sessionListeners);
      } catch {
        if (loadId !== sessionLoadId) return;
        // อย่าทำให้ signedIn เป็น false ชั่วคราว — จะล้างกลุ่มรอบันทึกใน sessionStorage โดยไม่ตั้งใจ
        sessionState = sessionState.sub
          ? { ...sessionState, ready: true }
          : { ...serverSession, ready: true };
        emit(sessionListeners);
      }
    })();
  }
  return sessionRequest;
}

function subscribeSession(listener: Listener) {
  sessionListeners.add(listener);
  void loadSession();
  return () => sessionListeners.delete(listener);
}

async function refreshSession() {
  await loadSession(true);
}

function confirmLegalTerms(acceptedVersion: string) {
  if (!sessionState.sub || !acceptedVersion) return;
  sessionState = { ...sessionState, legalAcceptedVersion: acceptedVersion };
  emit(sessionListeners);
}

function clearSignedInSession() {
  sessionLoadId += 1;
  sessionRequest = null;
  const { configured, dbConfigured, visionConfigured, accounts } = sessionState;
  setActiveCompanyAccount("");
  resetCompaniesBoot();
  sessionState = {
    ready: true,
    configured,
    dbConfigured,
    visionConfigured,
    sub: "",
    email: "",
    name: "",
    spreadsheetId: "",
    accounts,
    legalRequiredVersion: "",
    legalAcceptedVersion: "",
  };
  emit(sessionListeners);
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

async function setSpreadsheetIdForSession(sheet: string, alreadyConnected: boolean) {
  sessionState = { ...sessionState, spreadsheetId: sheet };
  emit(sessionListeners);
  const accountId = sessionState.sub || "__local__";
  if (!sessionState.dbConfigured && sessionState.sub) {
    if (sheet) localStorage.setItem(`lnwcost:sheet:${accountId}`, sheet);
    else localStorage.removeItem(`lnwcost:sheet:${accountId}`);
  }
  if (sessionState.dbConfigured && sessionState.sub && !alreadyConnected) {
    const response = await fetch("/api/user/spreadsheet", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spreadsheetId: sheet }),
    });
    if (!response.ok || (await response.json()).spreadsheetId !== sheet) {
      throw new Error("บันทึกชีตหลักไม่สำเร็จ");
    }
  }
}

let queueState: QueueState = { key: "", items: [], localItems: [], localCount: 0 };
const queueListeners = new Set<Listener>();

let refreshChain: Promise<void> = Promise.resolve();
let clientWipeInflight: Promise<void> | null = null;

function resetQueueForLoggedOut(): void {
  queueState = { key: "__local__", items: [], localItems: [], localCount: 0 };
  emit(queueListeners);
}

async function refreshQueue(accountId: string, signedIn: boolean) {
  const run = refreshChain.then(async () => {
    if (clientWipeInflight) await clientWipeInflight;
    if (!signedIn) {
      const guest = await listQueue("__local__");
      queueState = {
        key: accountId,
        items: guest.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
        localItems: [],
        localCount: 0,
      };
      emit(queueListeners);
      return;
    }
    const [own, local] = await Promise.all([
      listQueue(accountId),
      signedIn ? listQueue("__local__") : Promise.resolve([] as QueueRecord[]),
    ]);
    const localSorted = local.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
    queueState = {
      key: accountId,
      items: own.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
      localItems: localSorted,
      localCount: localSorted.length,
    };
    emit(queueListeners);
  });
  refreshChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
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

export function AppProvider({ children }: { children: React.ReactNode }) {
  const session = useSyncExternalStore(subscribeSession, () => sessionState, () => serverSession);
  const [sheetWarningAccount, setSheetWarningAccount] = useState("");
  const signedIn = Boolean(session.sub);
  const accountId = session.sub || "__local__";
  const prefs = useSyncExternalStore(
    subscribePrefs,
    () => (session.sub ? prefsFor(session.sub) : EMPTY_PREFS),
    () => EMPTY_PREFS,
  );
  const queue = useSyncExternalStore(subscribeQueue, () => queueState, () => queueState);
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const visibleQueue =
    queue.key === accountId ? queue : { key: accountId, items: [], localItems: [], localCount: 0 };

  useEffect(() => {
    scheduleAfterPaint(() => void refreshQueue(accountId, signedIn));
  }, [accountId, signedIn]);

  const queueHydrated = queue.key === accountId;

  useEffect(() => {
    if (!online || !queueHydrated) return;
    let cancelled = false;
    const run = () => void (async () => {
      const queued = visibleQueue.items;
      let changed = false;
      for (const item of queued) {
        if (cancelled || !item.blob || item.draft.lines.length > 0) continue;
        if (!isAnydocFileName(item.fileName) || !item.draft.note.includes("ออฟไลน์")) continue;
        const draft = { ...item.draft, lines: [...item.draft.lines] };
        await fillDraftFromAnydoc(draft, await item.blob.arrayBuffer(), item.fileName, true, prefs.consent.ocr);
        if (cancelled) return;
        await putQueueItem({ ...item, draft, updatedAt: new Date().toISOString() });
        changed = true;
      }
      if (!cancelled && changed) await refreshQueue(accountId, signedIn);
    })();
    scheduleAfterPaint(run);
    return () => {
      cancelled = true;
    };
  }, [accountId, online, prefs.consent.ocr, queueHydrated, signedIn, visibleQueue.items]);

  useEffect(() => {
    if (!signedIn || !online || !prefs.consent.ocr || !queueHydrated) return;
    let cancelled = false;
    const run = () => void (async () => {
      const queued = visibleQueue.items;
      let changed = false;
      for (const item of queued) {
        if (cancelled || item.status !== "queued") continue;
        if (!item.blob || item.draft.lines.length > 0 || !item.mimeType.startsWith("image/") || item.error) continue;
        if (item.draft.note.startsWith("อ่าน")) continue;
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
        if (cancelled) return;
        if (!response.ok) {
          await putQueueItem({ ...item, error: data.error ?? "อ่านรูปไม่สำเร็จ", updatedAt: new Date().toISOString() });
          changed = true;
          continue;
        }
        const draft = {
          ...item.draft,
          supplierName: item.draft.supplierName || data.supplierName || "",
          docType: data.docType === "quote" ? "quote" : item.draft.docType,
          docNumber: data.docNumber || item.draft.docNumber,
          vatMode: data.vatMode || item.draft.vatMode,
          billDiscount: data.billDiscount || item.draft.billDiscount,
          statedTotal: data.statedTotal || item.draft.statedTotal,
          lines: (data.lines ?? []).map((line, index) => readLine(line, `ocr-${index + 1}`)),
        };
        assignDocumentFacts(draft, data as Partial<DraftDocument>);
        await putQueueItem({ ...item, draft, updatedAt: new Date().toISOString() });
        changed = true;
      }
      if (!cancelled && changed) await refreshQueue(accountId, signedIn);
    })();
    scheduleAfterPaint(run);
    return () => {
      cancelled = true;
    };
  }, [accountId, online, prefs.consent.ocr, queueHydrated, signedIn, visibleQueue.items]);

  const value = useMemo<AppValue>(
    () => ({
      ready: session.ready,
      configured: session.configured,
      visionConfigured: session.visionConfigured,
      signedIn,
      queueHydrated,
      accountId,
      email: session.email,
      name: session.name,
      online,
      consent: prefs.consent,
      setConsent: (consent) => {
        if (!session.sub) return;
        writePrefs(session.sub, { ...prefsFor(session.sub), consent });
      },
      spreadsheetId: session.spreadsheetId,
      setSpreadsheetId: (sheet, options) => {
        if (session.sub !== sessionState.sub) return;
        setSheetWarningAccount("");
        void setSpreadsheetIdForSession(sheet, options?.alreadyConnected ?? false).catch(() => {
          if (sessionState.sub === session.sub && sessionState.spreadsheetId === sheet) {
            setSheetWarningAccount(accountId);
          }
        });
      },
      items: visibleQueue.items,
      refreshQueue: () => refreshQueue(accountId, signedIn),
      localCount: visibleQueue.localCount,
      localItems: visibleQueue.localItems,
      moveLocalQueue: async () => {
        const sub = sessionState.sub;
        if (!sub) return;
        await mergeLocalQueueIntoAccount(sub);
        await refreshQueue(sub, true);
      },
      refreshSession,
      accounts: session.accounts,
      switchAccount: async (sub) => {
        const response = await fetch("/api/auth/switch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sub }),
        });
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        if (!response.ok) return data.error ?? "สลับบัญชีไม่สำเร็จ";
        clearClientFetchCache();
        await refreshSession();
        await refreshQueue(sessionState.sub, Boolean(sessionState.sub));
        return null;
      },
      confirmLegalTerms,
      logout: async () => {
        const hadSub = Boolean(sessionState.sub);
        const loggedOutSub = sessionState.sub;
        let ok = false;
        try {
          const response = await fetch("/api/auth/logout", { method: "POST" });
          ok = response.ok;
        } catch {
          ok = false;
        }
        if (!ok) return false;
        clearSignedInSession();
        resetQueueForLoggedOut();
        if (hadSub && loggedOutSub) {
          const wipe = wipeClientDataOnLogout(loggedOutSub);
          clientWipeInflight = wipe;
          try {
            await wipe;
          } finally {
            if (clientWipeInflight === wipe) clientWipeInflight = null;
          }
        }
        return true;
      },
      legalRequiredVersion: session.legalRequiredVersion,
      legalAcceptedVersion: session.legalAcceptedVersion,
      legalTermsOk: !legalGateRequired(signedIn, session.legalRequiredVersion, session.legalAcceptedVersion),
    }),
    [
      accountId,
      online,
      prefs.consent,
      session,
      signedIn,
      queueHydrated,
      visibleQueue.items,
      visibleQueue.localCount,
      visibleQueue.localItems,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      <Fragment key={accountId}>{children}</Fragment>
      <NoticeModal
        open={sheetWarningAccount === accountId}
        noticeKind="warn"
        title="ยืนยันการบันทึกชีตหลักไม่ได้"
        description="กรุณาโหลดหน้าใหม่และตรวจสอบชีตหลักก่อนบันทึกข้อมูล"
        onDismiss={() => setSheetWarningAccount("")}
      />
    </AppContext.Provider>
  );
}

export function useApp(): AppValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp ต้องอยู่ใน AppProvider");
  return value;
}
