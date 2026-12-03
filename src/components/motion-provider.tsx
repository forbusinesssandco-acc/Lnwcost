"use client";

import {
  LayoutGroup,
  LazyMotion,
  MotionConfig,
  m,
  useReducedMotion,
  type Transition,
} from "framer-motion";
import { usePathname } from "next/navigation";
import { Suspense, useRef, type ReactNode } from "react";

const loadMotionFeatures = () => import("@/lib/motion-features").then((mod) => mod.default);

/** Shared motion — layout / route / overlay only; button hover stays CSS (`--icon-hover-scale`). */
export const lnwEaseOut: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Backdrop opacity — tween avoids spring overshoot on scrims. */
export const lnwFadeScrim: Transition = {
  duration: 0.16,
  ease: lnwEaseOut,
};

export const lnwSpringLayout: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 44,
  mass: 0.72,
};

export const lnwSpringRoute: Transition = {
  type: "spring",
  stiffness: 560,
  damping: 46,
  mass: 0.75,
};

export const lnwSpringOverlay: Transition = {
  type: "spring",
  stiffness: 580,
  damping: 48,
  mass: 0.7,
};

export function AppMotion({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user" transition={lnwSpringLayout}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

function RouteMotionInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const entered = useRef(new Set<string>());
  const firstPaint = !entered.current.has(pathname);
  if (firstPaint) entered.current.add(pathname);
  return (
    <m.div
      key={pathname}
      initial={reduce || firstPaint ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : lnwSpringRoute}
    >
      {children}
    </m.div>
  );
}

export function RouteMotion({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div>{children}</div>}>
      <RouteMotionInner>{children}</RouteMotionInner>
    </Suspense>
  );
}

export { LayoutGroup, m as motion };