import Decimal from "decimal.js";
import { poTotals } from "@/lib/po/money";
import type { ProductListRow } from "@/lib/sheets/product-list";
import { formatBaht } from "@/utils/format";

export const PRODUCT_CART_CHANGED_EVENT = "lnwcost:product-cart-changed";
export const PRODUCT_CART_LAUNCH_QUEUED_EVENT = "lnwcost:product-cart-launch-queued";
const STORAGE_PREFIX = "lnwcost:product-cart:";
export const PRODUCT_CART_LAUNCH_KEY = "lnwcost:product-cart-launch";

export type ProductCartLine = ProductListRow & { quantity: number };

/** Stable empty snapshot for SSR and useSyncExternalStore */
export const PRODUCT_CART_EMPTY_SNAPSHOT: ProductCartLine[] = [];

const cartSnapshotCache = new Map<string, { raw: string | null; lines: ProductCartLine[] }>();

export function productCartStorageKey(accountId: string): string {
  return `${STORAGE_PREFIX}${accountId.trim()}`;
}

function parseCart(raw: string | null): ProductCartLine[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as { lines?: ProductCartLine[] };
    if (!Array.isArray(data.lines)) return [];
    return data.lines.filter((line) => typeof line.productKey === "string" && line.productKey.trim());
  } catch {
    return [];
  }
}

export function getProductCartSnapshot(accountId: string): ProductCartLine[] {
  const id = accountId.trim();
  if (!id || typeof sessionStorage === "undefined") return PRODUCT_CART_EMPTY_SNAPSHOT;
  const key = productCartStorageKey(id);
  const raw = sessionStorage.getItem(key);
  const cached = cartSnapshotCache.get(id);
  if (cached && cached.raw === raw) return cached.lines;
  const parsed = parseCart(raw);
  if (parsed.length === 0) {
    cartSnapshotCache.set(id, { raw, lines: PRODUCT_CART_EMPTY_SNAPSHOT });
    return PRODUCT_CART_EMPTY_SNAPSHOT;
  }
  const lines = parsed.map((line) => ({ ...line }));
  cartSnapshotCache.set(id, { raw, lines });
  return lines;
}

export function readProductCart(accountId: string): ProductCartLine[] {
  return getProductCartSnapshot(accountId);
}

function mutableProductCartLines(accountId: string): ProductCartLine[] {
  const snap = getProductCartSnapshot(accountId);
  if (snap.length === 0) return [];
  return snap.map((line) => ({ ...line }));
}

function syncCartSnapshotCache(accountId: string, raw: string | null, lines: ProductCartLine[]): void {
  const id = accountId.trim();
  if (lines.length === 0) cartSnapshotCache.set(id, { raw, lines: PRODUCT_CART_EMPTY_SNAPSHOT });
  else cartSnapshotCache.set(id, { raw, lines: lines.map((line) => ({ ...line })) });
}

function emitCartChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(PRODUCT_CART_CHANGED_EVENT));
}

export function writeProductCart(accountId: string, lines: ProductCartLine[]): void {
  const id = accountId.trim();
  if (!id || typeof sessionStorage === "undefined") return;
  const key = productCartStorageKey(id);
  const raw = lines.length === 0 ? null : JSON.stringify({ lines });
  if (lines.length === 0) sessionStorage.removeItem(key);
  else sessionStorage.setItem(key, raw!);
  syncCartSnapshotCache(id, raw, lines);
  emitCartChanged();
}

export function productCartTotalQuantity(lines: ProductCartLine[]): number {
  return lines.reduce((sum, line) => sum + Math.max(1, line.quantity || 1), 0);
}

function unitPriceClean(raw: string): string {
  const cleaned = raw.trim().replace(/,/g, "");
  return /^-?\d+(\.\d+)?$/.test(cleaned) ? cleaned : "0";
}

/** แสดงราคาตระกร้า — ปัดทศนิยม 2 ตำแหน่ง ข้อมูลจากชีตเป็นราคายังไม่รวมภาษี */
export function formatProductCartBaht(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "—";
  const cleaned = trimmed.replace(/,/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return "—";
  const rounded = new Decimal(cleaned).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
  return formatBaht(rounded);
}

export const PRODUCT_CART_EX_VAT_LABEL = "ไม่รวมภาษี";

export function productCartLineSubtotal(line: ProductCartLine): string {
  const qty = String(Math.max(1, line.quantity || 1));
  return poTotals(
    [{ quantity: qty, unitPrice: unitPriceClean(line.effectiveUnitPrice), discount: "0" }],
    "0",
    false,
  ).lineAmounts[0]!;
}

export function productCartGrandTotal(lines: ProductCartLine[]): string {
  if (lines.length === 0) return formatBaht("0");
  const payload = lines.map((line) => ({
    quantity: String(Math.max(1, line.quantity || 1)),
    unitPrice: unitPriceClean(line.effectiveUnitPrice),
    discount: "0",
  }));
  return formatBaht(poTotals(payload, "0", false).subtotal);
}

export function changeProductCartQuantity(accountId: string, productKey: string, delta: number): void {
  const lines = mutableProductCartLines(accountId);
  const hit = lines.find((line) => line.productKey === productKey);
  if (!hit) return;
  hit.quantity = Math.max(1, hit.quantity + delta);
  writeProductCart(accountId, lines);
}

export function setProductCartQuantity(accountId: string, productKey: string, quantity: number): void {
  const lines = mutableProductCartLines(accountId);
  const hit = lines.find((line) => line.productKey === productKey);
  if (!hit) return;
  hit.quantity = Math.max(1, quantity);
  writeProductCart(accountId, lines);
}

export function addProductToCart(accountId: string, row: ProductListRow): void {
  const lines = mutableProductCartLines(accountId);
  const hit = lines.find((line) => line.productKey === row.productKey);
  if (hit) hit.quantity = Math.max(1, hit.quantity) + 1;
  else lines.push({ ...row, quantity: 1 });
  writeProductCart(accountId, lines);
}

export function removeProductFromCart(accountId: string, productKey: string): void {
  writeProductCart(
    accountId,
    readProductCart(accountId).filter((line) => line.productKey !== productKey),
  );
}

export function clearProductCart(accountId: string): void {
  writeProductCart(accountId, []);
}

export function clearProductCartSessionStorage(): void {
  if (typeof sessionStorage === "undefined") return;
  const drop: string[] = [];
  for (let i = 0; i < sessionStorage.length; i += 1) {
    const key = sessionStorage.key(i);
    if (key?.startsWith(STORAGE_PREFIX) || key === PRODUCT_CART_LAUNCH_KEY) drop.push(key);
  }
  for (const key of drop) sessionStorage.removeItem(key);
  cartSnapshotCache.clear();
  emitCartChanged();
}

export type ProductCartLaunchRequest = { accountId: string; mode: string };

export function queueProductCartLaunch(accountId: string, mode: string): void {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.setItem(
    PRODUCT_CART_LAUNCH_KEY,
    JSON.stringify({ accountId: accountId.trim(), mode } satisfies ProductCartLaunchRequest),
  );
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(PRODUCT_CART_LAUNCH_QUEUED_EVENT));
  }
}

export function takeProductCartLaunchRequest(accountId: string): string | null {
  if (!accountId.trim() || typeof sessionStorage === "undefined") return null;
  const raw = sessionStorage.getItem(PRODUCT_CART_LAUNCH_KEY);
  sessionStorage.removeItem(PRODUCT_CART_LAUNCH_KEY);
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as ProductCartLaunchRequest;
    if (data.accountId !== accountId.trim() || typeof data.mode !== "string") return null;
    return data.mode;
  } catch {
    return null;
  }
}