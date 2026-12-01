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
import type { ReactNode } from "react";

const loadMotionFeatures = () => import("@/lib/motion-features").then((mod) => mod.default);

/** Shared motion — layout / route / overlay only; button hover stays CSS (`--icon-hover-scale`). */
export const lnwSpringLayout: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 32,
  mass: 0.85,
};

export const lnwSpringRoute: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 38,
  mass: 0.9,
};

export const lnwSpringOverlay: Transition = {
  type: "spring",
  stiffness: 460,
  damping: 36,
  mass: 0.88,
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

export function RouteMotion({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  return (
    <m.div
      key={pathname}
      initial={reduce ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : lnwSpringRoute}
    >
      {children}
    </m.div>
  );
}

export { LayoutGroup, m as motion };