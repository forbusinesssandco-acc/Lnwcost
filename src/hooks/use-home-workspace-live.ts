"use client";

import { useCallback, useEffect, useRef } from "react";
import { useSyncExternalStore } from "react";
import { useApp } from "@/components/app-state";
import {
  HOME_WORKSPACE_LIVE_EMPTY,
  getHomeWorkspaceLiveSnapshot,
  publishHomeWorkspaceLive,
  resetHomeWorkspaceLive,
  subscribeHomeWorkspaceLive,
  type HomeWorkspaceLiveSnapshot,
} from "@/lib/home-workspace-live";
import {
  homeImportSessionStorageKey,
  pruneImportStacks,
  readHomeImportSession,
  reconcileImportStacks,
} from "@/lib/home-import-session";
import { listQueue } from "@/lib/offline/db";

const POLL_MS = 2000;

/** welcome พรีวิว — ซิงก์เฉพาะเมื่อเข้าสู่ระบบแล้ว (ก่อนหน้า /welcome จะไม่โชว์ข้อมูลคิว/ข้อความค้าง) */
export function useHomeWorkspaceLiveSnapshot(): HomeWorkspaceLiveSnapshot {
  const app = useApp();
  const genRef = useRef(0);

  const snapshot = useSyncExternalStore(
    subscribeHomeWorkspaceLive,
    getHomeWorkspaceLiveSnapshot,
    () => HOME_WORKSPACE_LIVE_EMPTY,
  );

  const refreshFromStorage = useCallback(async () => {
    if (!app.signedIn) return;
    const gen = ++genRef.current;
    const accountId = app.accountId;
    const session = readHomeImportSession(accountId);
    const items = await listQueue(accountId);
    if (gen !== genRef.current) return;
    const itemIds = new Set(items.map((item) => item.id));
    const hidden = (session.hiddenQueueIds ?? []).filter((id) => itemIds.has(id));
    const stacks = reconcileImportStacks(
      pruneImportStacks(session.stacks, itemIds),
      [...itemIds],
      hidden,
    );
    publishHomeWorkspaceLive({
      accountId,
      stackCount: stacks.length,
    });
  }, [app.accountId, app.signedIn]);

  useEffect(() => {
    if (!app.signedIn) {
      resetHomeWorkspaceLive();
      return;
    }
    publishHomeWorkspaceLive({ accountId: app.accountId });
  }, [app.accountId, app.items.length, app.localCount, app.signedIn]);

  useEffect(() => {
    if (!app.signedIn) return;
    void refreshFromStorage();
    const key = homeImportSessionStorageKey(app.accountId);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) void refreshFromStorage();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshFromStorage();
    };
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisible);
    const interval = window.setInterval(() => void refreshFromStorage(), POLL_MS);
    return () => {
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(interval);
    };
  }, [app.accountId, app.signedIn, refreshFromStorage]);

  return app.signedIn ? snapshot : HOME_WORKSPACE_LIVE_EMPTY;
}