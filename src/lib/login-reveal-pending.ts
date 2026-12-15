export const LOGIN_REVEAL_SESSION_KEY = "lnwcost:login-reveal-pending";
/** ใส่บน body — คู่กับ suppressHydrationWarning ใน layout */
export const LOGIN_REVEAL_BODY_CLASS = "login-reveal-pending";

const REVEAL_VIDEO = "/brand/lnwcost-reveal.mp4";

/** บังคับออกถ้า ended ไม่ยิง */
export const LOGIN_REVEAL_FAILSAFE_MS = 20000;
/** Fade overlay + หน้าหลัก — ให้จบพร้อมกัน */
export const LOGIN_REVEAL_EXIT_MS = 900;

export const HOME_REVEAL_READY_EVENT = "lnwcost:home-reveal-ready";

let revealVideoPreload: Promise<void> | null = null;

export function preloadLoginRevealVideo(): void {
  if (typeof window === "undefined") return;
  revealVideoPreload ??= new Promise((resolve) => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.oncanplaythrough = () => resolve();
    video.onerror = () => resolve();
    video.src = REVEAL_VIDEO;
    video.load();
  });
}

export function applyLoginRevealBodyLock(): void {
  if (typeof document === "undefined") return;
  document.body.classList.add(LOGIN_REVEAL_BODY_CLASS);
}

export function releaseLoginRevealBodyLock(): void {
  if (typeof document === "undefined") return;
  document.body.classList.remove(LOGIN_REVEAL_BODY_CLASS);
}

export function markLoginRevealPending(): void {
  preloadLoginRevealVideo();
  if (typeof window !== "undefined") {
    void import("@/components/home-screen");
  }
  applyLoginRevealBodyLock();
  try {
    sessionStorage.setItem(LOGIN_REVEAL_SESSION_KEY, "1");
  } catch {
    // sessionStorage unavailable
  }
}

export function clearLoginRevealPending(): void {
  releaseLoginRevealBodyLock();
  try {
    sessionStorage.removeItem(LOGIN_REVEAL_SESSION_KEY);
  } catch {
    // sessionStorage unavailable
  }
}

export function isLoginRevealPending(): boolean {
  try {
    return sessionStorage.getItem(LOGIN_REVEAL_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}