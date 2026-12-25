"use client";

import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { lnwEaseOut } from "@/components/motion-provider";
import {
  PRODUCT_CART_FLY_EVENT,
  buildProductCartFlyKeyframes,
  computeProductCartFlyPath,
  type ProductCartFlyDetail,
  type ProductCartFlyPath,
} from "@/lib/product-cart-fly";

const FLY_SIZE = 36;
const FLY_HALF = FLY_SIZE / 2;

type FlyItem = { id: number; path: ProductCartFlyPath };

function ProductCartFlyPiece({ path, onDone }: { path: ProductCartFlyPath; onDone: () => void }) {
  const frames = useMemo(() => buildProductCartFlyKeyframes(path, FLY_HALF), [path]);

  return (
    <m.div
      className="pointer-events-none fixed left-0 top-0 z-[260] flex size-9 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--glass-fill-strong)] shadow-[0_4px_14px_rgba(58,82,120,0.22)] backdrop-blur-sm"
      initial={{ x: frames.x[0], y: frames.y[0], scale: 1, opacity: 1 }}
      animate={{
        x: frames.x,
        y: frames.y,
        scale: frames.scale,
        opacity: frames.opacity,
      }}
      transition={{ duration: 0.7, ease: lnwEaseOut, times: frames.times }}
      onAnimationComplete={onDone}
    >
      <LucideGlyph icon={UiIcons.shoppingCart} size={17} className="text-[var(--emerald-ink)]" />
    </m.div>
  );
}

/** ต้องอยู่ใต้ AppMotion (LazyMotion) — ห้าม portal ออกนอก tree */
export function ProductCartFlyLayer() {
  const reduce = useReducedMotion();
  const [flies, setFlies] = useState<FlyItem[]>([]);

  useEffect(() => {
    const onFly = (event: Event) => {
      const detail = (event as CustomEvent<ProductCartFlyDetail>).detail;
      if (!detail?.from) return;
      const path = computeProductCartFlyPath(detail.from);
      if (!path) return;
      setFlies((prev) => [...prev, { id: Date.now() + Math.random(), path }]);
    };
    window.addEventListener(PRODUCT_CART_FLY_EVENT, onFly);
    return () => window.removeEventListener(PRODUCT_CART_FLY_EVENT, onFly);
  }, []);

  const removeFly = useCallback((id: number) => {
    setFlies((prev) => prev.filter((row) => row.id !== id));
  }, []);

  if (reduce) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[260]" aria-hidden>
      <AnimatePresence>
        {flies.map((fly) => (
          <ProductCartFlyPiece key={fly.id} path={fly.path} onDone={() => removeFly(fly.id)} />
        ))}
      </AnimatePresence>
    </div>
  );
}