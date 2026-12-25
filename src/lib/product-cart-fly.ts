export const PRODUCT_CART_FLY_EVENT = "lnwcost:product-cart-fly";

export type ProductCartFlyDetail = { from: DOMRectReadOnly };

export function queueProductCartFly(source: HTMLElement | null): void {
  if (!source || typeof window === "undefined") return;
  const dispatch = () => {
    const from = source.getBoundingClientRect();
    window.dispatchEvent(
      new CustomEvent<ProductCartFlyDetail>(PRODUCT_CART_FLY_EVENT, { detail: { from } }),
    );
  };
  if (typeof requestAnimationFrame !== "function") {
    dispatch();
    return;
  }
  // รอ badge ปุ่มตระกร้าบนหัวข้อวาดหลัง cart.add
  requestAnimationFrame(() => requestAnimationFrame(dispatch));
}

const FLY_TARGET_SELECTORS = [
  "[data-lnw-product-cart-fly-target]",
  "[data-lnw-product-cart-target]",
] as const;

function findVisibleFlyTarget(selector: string): HTMLElement | null {
  const nodes = document.querySelectorAll<HTMLElement>(selector);
  for (const node of nodes) {
    const rect = node.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return node;
  }
  return null;
}

export function findVisibleProductCartFlyTarget(): HTMLElement | null {
  for (const selector of FLY_TARGET_SELECTORS) {
    const hit = findVisibleFlyTarget(selector);
    if (hit) return hit;
  }
  return null;
}

/** @deprecated use findVisibleProductCartFlyTarget */
export function findVisibleProductCartNavTarget(): HTMLElement | null {
  return findVisibleProductCartFlyTarget();
}

export type ProductCartFlyPath = {
  sx: number;
  sy: number;
  midX: number;
  arcY: number;
  ex: number;
  ey: number;
};

export function computeProductCartFlyPath(from: DOMRectReadOnly): ProductCartFlyPath | null {
  const target = findVisibleProductCartFlyTarget();
  if (!target) return null;
  const to = target.getBoundingClientRect();
  const sx = from.left + from.width / 2;
  const sy = from.top + from.height / 2;
  const ex = to.left + to.width / 2;
  const ey = to.top + to.height / 2;
  const midX = (sx + ex) / 2;
  const lift = Math.min(112, Math.abs(sx - ex) * 0.42 + 52);
  const arcY = Math.min(sy, ey) - lift;
  return { sx, sy, midX, arcY, ex, ey };
}

export type ProductCartFlyKeyframes = {
  x: number[];
  y: number[];
  scale: number[];
  opacity: number[];
  times: number[];
};

/** สุ่มจุดตามโค้ง quadratic bezier — จุดกลางดึงขึ้นเหนือเส้นตรง */
export function buildProductCartFlyKeyframes(
  path: ProductCartFlyPath,
  halfSize: number,
  steps = 16,
): ProductCartFlyKeyframes {
  const p0 = { x: path.sx, y: path.sy };
  const p1 = { x: path.midX, y: path.arcY };
  const p2 = { x: path.ex, y: path.ey };
  const x: number[] = [];
  const y: number[] = [];
  const scale: number[] = [];
  const opacity: number[] = [];
  const times: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    x.push(u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x - halfSize);
    y.push(u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y - halfSize);
    scale.push(1 - t * 0.68);
    opacity.push(t < 0.82 ? 1 : 1 - ((t - 0.82) / 0.18) * 0.92);
    times.push(t);
  }
  return { x, y, scale, opacity, times };
}