"use client";

import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import type { CSSProperties, ReactNode } from "react";
import { lnwSpringLayout } from "@/components/motion-provider";

/** Portaled floaters (combobox, calendar, calc) — enter/exit matches `glass-select`. */
export function FixedPopoverMotion({
  show,
  motionKey,
  className,
  style,
  children,
  onExitComplete,
}: {
  show: boolean;
  motionKey: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  onExitComplete?: () => void;
}) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false} onExitComplete={onExitComplete}>
      {show ? (
        <m.div
          key={motionKey}
          className={className}
          style={style}
          initial={reduce ? false : { opacity: 0, y: -4, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
          transition={reduce ? { duration: 0 } : lnwSpringLayout}
        >
          {children}
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}