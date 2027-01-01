import { clearQuickCompareSessionStorage } from "@/components/quick-price-compare-session";
import { clearClientFetchCache } from "@/lib/sheets/client-fetch-cache";
import { clearProductCartSessionStorage } from "@/lib/product-cart";
import { resetCompaniesBoot } from "@/lib/companies/store";
import { wipeCompanyDb } from "@/lib/companies/account-db";
import { clearHomeImportSessionStorage } from "@/lib/home-import-session";
import { wipeAppIndexedDb } from "@/lib/offline/db";

export const LOGGED_OUT_CLIENT_EVENT = "lnwcost:logged-out-client";

/** ล้าง sessionStorage ที่เก็บงานค้างบนเครื่อง */
export function clearLoggedOutClientStorage(): void {
  if (typeof window === "undefined") return;
  clearClientFetchCache();
  clearHomeImportSessionStorage();
  clearQuickCompareSessionStorage();
  clearProductCartSessionStorage();
  const drop: string[] = [];
  for (let i = 0; i < sessionStorage.length; i += 1) {
    const key = sessionStorage.key(i);
    if (key?.startsWith("lnwcost:workbook-reconcile:")) drop.push(key);
  }
  for (const key of drop) sessionStorage.removeItem(key);
  window.dispatchEvent(new Event(LOGGED_OUT_CLIENT_EVENT));
}

/** ล้างแคชบนเครื่องถาวร — เรียกจาก logout หลังยืนยันเท่านั้น */
export async function wipeClientDataOnLogout(accountId: string): Promise<void> {
  clearLoggedOutClientStorage();
  await Promise.all([wipeAppIndexedDb(), wipeCompanyDb(accountId)]);
  resetCompaniesBoot();
}
