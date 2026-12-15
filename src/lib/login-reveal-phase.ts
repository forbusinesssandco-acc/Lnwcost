"use client";

import { useSyncExternalStore } from "react";

export type LoginRevealPhase = "idle" | "show" | "exit";

let phase: LoginRevealPhase = "idle";
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function syncLoginRevealPhase(next: LoginRevealPhase): void {
  phase = next;
  emit();
}

export function useLoginRevealPhase(): LoginRevealPhase {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => phase,
    () => "idle" as LoginRevealPhase,
  );
}

export function loginRevealCoversPath(pathname: string): boolean {
  return pathname === "/" || pathname === "/welcome";
}

export function loginRevealOnHome(pathname: string, revealPhase: LoginRevealPhase): boolean {
  return (revealPhase === "show" || revealPhase === "exit") && loginRevealCoversPath(pathname);
}

export function loginRevealHidesShell(pathname: string, revealPhase: LoginRevealPhase): boolean {
  return revealPhase === "show" && loginRevealCoversPath(pathname);
}

/** opacity 0→1 ใต้ overlay ขณะ exit */
export function loginRevealShellEntrance(pathname: string, revealPhase: LoginRevealPhase): boolean {
  return revealPhase === "exit" && loginRevealCoversPath(pathname);
}