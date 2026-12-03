"use client";

import { useCallback, useSyncExternalStore } from "react";
import { readActiveProjectTab, writeActiveProjectTab } from "@/lib/projects/active-project";
import { useApp } from "@/components/app-state";

function subscribe(accountId: string, onStoreChange: () => void) {
  function onCustom() {
    onStoreChange();
  }
  window.addEventListener("storage", onCustom);
  window.addEventListener("lnwcost:active-project", onCustom);
  return () => {
    window.removeEventListener("storage", onCustom);
    window.removeEventListener("lnwcost:active-project", onCustom);
  };
}

export function useActiveProject() {
  const { accountId } = useApp();
  const tab = useSyncExternalStore(
    (onChange) => subscribe(accountId, onChange),
    () => readActiveProjectTab(accountId),
    () => "",
  );

  const setActiveProjectTab = useCallback(
    (next: string) => {
      writeActiveProjectTab(accountId, next);
      window.dispatchEvent(new Event("lnwcost:active-project"));
    },
    [accountId],
  );

  return { activeProjectTab: tab, setActiveProjectTab };
}