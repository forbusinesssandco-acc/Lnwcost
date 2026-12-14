import { clearQuickCompareSessionStorage } from "@/components/quick-price-compare-session";
import { resetCompaniesBoot } from "@/lib/companies/store";
import { resetHomeWorkspaceLive } from "@/lib/home-workspace-live";
import { clearHomeImportSessionStorage } from "@/lib/home-import-session";
import { wipeAppIndexedDb } from "@/lib/offline/db";

export const LOGGED_OUT_CLIENT_EVENT = "lnwcost:logged-out-client";

/** ล้าง sessionStorage ที่เก็บงานค้างบนเครื่อง */
export function clearLoggedOutClientStorage(): void {
  if (typeof window === "undefined") return;
  clearHomeImportSessionStorage();
  clearQuickCompareSessionStorage();
  const drop: string[] = [];
  for (let i = 0; i < sessionStorage.length; i += 1) {
    const key = sessionStorage.key(i);
    if (key?.startsWith("lnwcost:workbook-reconcile:")) drop.push(key);
  }
  for (const key of drop) sessionStorage.removeItem(key);
  resetHomeWorkspaceLive();
  window.dispatchEvent(new Event(LOGGED_OUT_CLIENT_EVENT));
}

/** ล้างแคชบนเครื่องถาวร — เรียกจาก logout หลังยืนยันเท่านั้น */
export async function wipeClientDataOnLogout(): Promise<void> {
  clearLoggedOutClientStorage();
  await wipeAppIndexedDb();
  resetCompaniesBoot();
}