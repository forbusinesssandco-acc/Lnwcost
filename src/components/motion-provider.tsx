"use client";

import {
  LayoutGroup,
  MotionConfig,
  motion,
  useReducedMotion,
  type Spring,
  type Transition,
} from "framer-motion";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Shared motion — layout / route / overlay only; button hover stays CSS (`--icon-hover-scale`). */
export const lnwSpringLayout: Spring = {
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

export const lnwSpringOverlay: Spring = {
  type: "spring",
  stiffness: 460,
  damping: 36,
  mass: 0.88,
};

export function AppMotion({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={lnwSpringLayout}>
      {children}
    </MotionConfig>
  );
}

export function RouteMotion({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={pathname}
      initial={reduce ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : lnwSpringRoute}
    >
      {children}
    </motion.div>
  );
}

export { LayoutGroup, motion };