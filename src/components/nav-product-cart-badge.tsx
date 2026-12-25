"use client";

import { useProductCart } from "@/hooks/use-product-cart";

export function NavProductCartBadge({ accountId }: { accountId: string }) {
  const { count } = useProductCart(accountId);
  if (count <= 0) return null;
  const label = count > 99 ? "99+" : String(count);
  return (
    <span
      className="num pointer-events-none absolute -right-0.5 -top-0.5 z-[2] flex min-h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-[var(--amber)] px-1 text-[10px] leading-none text-white"
      aria-hidden
    >
      {label}
    </span>
  );
}