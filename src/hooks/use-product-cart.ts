"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  PRODUCT_CART_CHANGED_EVENT,
  PRODUCT_CART_EMPTY_SNAPSHOT,
  addProductToCart,
  changeProductCartQuantity,
  clearProductCart,
  getProductCartSnapshot,
  productCartGrandTotal,
  productCartTotalQuantity,
  removeProductFromCart,
  setProductCartQuantity,
} from "@/lib/product-cart";
import { parseQtyNumber } from "@/utils/format";
import type { ProductListRow } from "@/lib/sheets/product-list";

function subscribe(onChange: () => void) {
  window.addEventListener(PRODUCT_CART_CHANGED_EVENT, onChange);
  return () => window.removeEventListener(PRODUCT_CART_CHANGED_EVENT, onChange);
}

function getServerSnapshot() {
  return PRODUCT_CART_EMPTY_SNAPSHOT;
}

export function useProductCart(accountId: string) {
  const lines = useSyncExternalStore(
    subscribe,
    () => getProductCartSnapshot(accountId),
    getServerSnapshot,
  );
  const count = productCartTotalQuantity(lines);
  const grandTotal = productCartGrandTotal(lines);

  const add = useCallback(
    (row: ProductListRow) => {
      if (!accountId.trim()) return;
      addProductToCart(accountId, row);
    },
    [accountId],
  );

  const remove = useCallback(
    (productKey: string) => {
      if (!accountId.trim()) return;
      removeProductFromCart(accountId, productKey);
    },
    [accountId],
  );

  const clear = useCallback(() => {
    if (!accountId.trim()) return;
    clearProductCart(accountId);
  }, [accountId]);

  const stepQty = useCallback(
    (productKey: string, delta: number) => {
      if (!accountId.trim()) return;
      changeProductCartQuantity(accountId, productKey, delta);
    },
    [accountId],
  );

  const setQty = useCallback(
    (productKey: string, value: string) => {
      if (!accountId.trim()) return;
      const parsed = parseQtyNumber(value);
      if (parsed <= 0) return;
      setProductCartQuantity(accountId, productKey, parsed);
    },
    [accountId],
  );

  return { lines, count, grandTotal, add, remove, clear, stepQty, setQty };
}