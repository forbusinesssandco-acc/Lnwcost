const STORAGE_PREFIX = "lnwcost:active-project:";

export function activeProjectStorageKey(accountId: string): string {
  return `${STORAGE_PREFIX}${accountId || "local"}`;
}

export function readActiveProjectTab(accountId: string): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(activeProjectStorageKey(accountId))?.trim() ?? "";
  } catch {
    return "";
  }
}

export function writeActiveProjectTab(accountId: string, tabTitle: string): void {
  if (typeof window === "undefined") return;
  const key = activeProjectStorageKey(accountId);
  try {
    const next = tabTitle.trim();
    if (!next) localStorage.removeItem(key);
    else localStorage.setItem(key, next);
  } catch {
    /* quota / private mode */
  }
}