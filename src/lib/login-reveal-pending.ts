export const LOGIN_REVEAL_SESSION_KEY = "lnwcost:login-reveal-pending";
/** คุกกี้สั้น ๆ หลัง OAuth สำเร็จ — layout อ่านได้ฝั่งเซิร์ฟเวอร์ */
export const LOGIN_REVEAL_COOKIE = "lnwcost_login_reveal";
/** ใส่บน html/body — คู่กับ suppressHydrationWarning ใน layout */
export const LOGIN_REVEAL_BODY_CLASS = "login-reveal-pending";

const REVEAL_VIDEO = "/brand/lnwcost-reveal.mp4";

/** บังคับออกถ้า ended ไม่ยิง */
export const LOGIN_REVEAL_FAILSAFE_MS = 20000;
/** Fade overlay + หน้าหลัก — ให้จบพร้อมกัน */
export const LOGIN_REVEAL_EXIT_MS = 900;
export const LOGIN_REVEAL_COOKIE_MAX_AGE = 120;

export const HOME_REVEAL_READY_EVENT = "lnwcost:home-reveal-ready";

export type LoginRevealGate = "evaluating" | "play" | "app";

/** ตัดสินก่อนเปิดแดชบอร์ด — ยังไม่ hydrate หรือยังไม่รู้เซสชันตอนมีคุกกี้ ห้ามเปิดแอป */
export function resolveLoginRevealGate(input: {
  hydrated: boolean;
  pending: boolean;
  authReady: boolean;
  signedIn: boolean;
}): LoginRevealGate {
  if (!input.hydrated) return "evaluating";
  if (!input.pending) return "app";
  if (!input.authReady) return "evaluating";
  if (input.signedIn) return "play";
  return "app";
}

let revealVideoPreload: Promise<void> | null = null;

const pendingListeners = new Set<() => void>();

function emitLoginRevealPending() {
  pendingListeners.forEach((listener) => listener());
}

export function subscribeLoginRevealPending(listener: () => void): () => void {
  pendingListeners.add(listener);
  return () => pendingListeners.delete(listener);
}

function readRevealCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((part) => part.trim() === `${LOGIN_REVEAL_COOKIE}=1`);
}

export function getLoginRevealPendingSnapshot(): boolean {
  return isLoginRevealPending();
}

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
  document.documentElement.setAttribute("data-login-reveal", "1");
  document.documentElement.classList.add(LOGIN_REVEAL_BODY_CLASS);
  document.body.classList.add(LOGIN_REVEAL_BODY_CLASS);
}

export function releaseLoginRevealBodyLock(): void {
  if (typeof document === "undefined") return;
  document.documentElement.removeAttribute("data-login-reveal");
  document.documentElement.classList.remove(LOGIN_REVEAL_BODY_CLASS);
  document.body.classList.remove(LOGIN_REVEAL_BODY_CLASS);
}

export function clearLoginRevealPending(): void {
  releaseLoginRevealBodyLock();
  try {
    sessionStorage.removeItem(LOGIN_REVEAL_SESSION_KEY);
  } catch {
    // sessionStorage unavailable
  }
  if (typeof document !== "undefined") {
    document.cookie = `${LOGIN_REVEAL_COOKIE}=; Max-Age=0; path=/; SameSite=Lax`;
  }
  emitLoginRevealPending();
}

export function isLoginRevealPending(): boolean {
  if (readRevealCookie()) return true;
  try {
    return sessionStorage.getItem(LOGIN_REVEAL_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

if (typeof window !== "undefined" && isLoginRevealPending()) {
  applyLoginRevealBodyLock();
  preloadLoginRevealVideo();
}