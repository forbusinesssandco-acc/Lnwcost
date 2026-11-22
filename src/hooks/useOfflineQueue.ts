"use client";

import { useApp } from "@/components/app-state";

/** Offline queue + connectivity for the active Google account. */
export function useOfflineQueue() {
  const app = useApp();
  return {
    accountId: app.accountId,
    items: app.items,
    localCount: app.localCount,
    online: app.online,
    refreshQueue: app.refreshQueue,
    moveLocalQueue: app.moveLocalQueue,
  };
}