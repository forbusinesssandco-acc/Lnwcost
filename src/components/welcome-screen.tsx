"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { useApp } from "@/components/app-state";
import { GoogleSignInIcon } from "@/components/icons";
import { focusRing } from "@/components/ui-surface";
import { brand } from "@/config/brand";
import { markLoginRevealPending, preloadLoginRevealVideo } from "@/lib/login-reveal-pending";

const loginClass = `glass-btn glass-btn-emphasis spring home-bento-action-btn flex min-h-12 w-full items-center justify-center gap-2 rounded-[1.25rem] px-4 text-base touch-manipulation ${focusRing}`;
const legalClass = `rounded-sm text-sm text-[var(--emerald-ink)] underline decoration-[color-mix(in_srgb,var(--emerald)_35%,var(--line))] underline-offset-[3px] hover:decoration-[var(--emerald)] ${focusRing}`;

function welcomeAlert(error: string | null): string {
  if (error === "banned") return "บัญชีนี้ถูกระงับ";
  if (error === "oauth") return "เข้าสู่ระบบไม่สำเร็จ ตรวจ Google OAuth และ SESSION_SECRET บนเซิร์ฟเวอร์";
  return "";
}

export function WelcomeScreen() {
  const app = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const alert = welcomeAlert(params.get("error"));
  const name = brand.name.trim() || "Lnwcost";
  const line =
    brand.description.trim() || "เทียบราคา สร้างเอกสาร และฐานข้อมูล";

  useEffect(() => {
    preloadLoginRevealVideo();
  }, []);

  useEffect(() => {
    if (app.ready && app.signedIn) router.replace("/");
  }, [app.ready, app.signedIn, router]);

  if (app.ready && app.signedIn) {
    return null;
  }

  return (
    <div className="welcome-screen flex min-h-dvh items-center justify-center px-4 py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <section
        className="bento-home glass-card bento-tile w-full min-w-0 max-w-md rounded-[28px] px-6 py-8 sm:px-8"
        aria-labelledby="welcome-title"
      >
        <h1 id="welcome-title" className="min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- static logo from /public */}
          <img
            src="/brand/lnwcost-logo.png"
            alt={name}
            className="h-[clamp(2rem,5vw,2.375rem)] w-auto max-w-full object-contain object-left"
            width={1016}
            height={210}
            decoding="async"
          />
        </h1>
        <p className="mt-3 max-w-[40ch] text-base leading-relaxed text-[var(--emerald-ink)]">{line}</p>
        {alert ? (
          <p className="mt-4 text-sm leading-relaxed text-[var(--color-destructive)]" role="alert">
            {alert}
          </p>
        ) : null}
        <a
          href="/api/auth/google?from=welcome"
          className={`${loginClass} mt-8`}
          onClick={() => markLoginRevealPending()}
        >
          <span className="glass-btn-label inline-flex items-center justify-center gap-2 text-[var(--emerald-ink)]">
            <GoogleSignInIcon size={22} />
            เข้าสู่ระบบด้วย Google
          </span>
        </a>
        <nav className="mt-8 flex w-full flex-wrap justify-center gap-x-4 gap-y-2" aria-label="กฎหมาย">
          <Link href="/privacy" className={legalClass}>
            นโยบายความเป็นส่วนตัว
          </Link>
          <Link href="/terms" className={legalClass}>
            ข้อกำหนดการใช้งาน
          </Link>
        </nav>
      </section>
    </div>
  );
}