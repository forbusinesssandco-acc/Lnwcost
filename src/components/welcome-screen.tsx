"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { useApp } from "@/components/app-state";
import { GoogleSignInIcon } from "@/components/icons";
import { focusRing } from "@/components/ui-surface";
import { brand } from "@/config/brand";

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
    brand.description.trim() || "ถ่ายรูปบิลและใบเสนอราคา แล้วเทียบราคาต่อหน่วยในชีตของคุณ";

  useEffect(() => {
    if (app.ready && app.signedIn) router.replace("/");
  }, [app.ready, app.signedIn, router]);

  if (app.ready && app.signedIn) {
    return (
      <div className="welcome-screen flex min-h-dvh items-center justify-center px-4">
        <p className="text-[var(--emerald-ink)]">กำลังเปิดหน้าหลัก…</p>
      </div>
    );
  }

  return (
    <div className="welcome-screen flex min-h-dvh items-center px-4 py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <div className="welcome-layout mx-auto w-full min-w-0">
        <aside className="welcome-preview-pane order-2 flex w-full min-w-0 justify-center lg:order-1">
          <div className="welcome-preview-frame bento-home glass-card bento-tile w-full min-w-0 overflow-hidden rounded-[28px] p-0">
            <img
              src="/welcome-workspace.png"
              srcSet="/welcome-workspace.png 1x, /welcome-workspace@2x.png 2x"
              alt=""
              width={760}
              height={436}
              decoding="sync"
              fetchPriority="high"
              className="welcome-preview-shot shrink-0"
            />
          </div>
        </aside>
        <div className="welcome-sign-in-pane order-1 flex min-w-0 justify-center lg:order-2 lg:justify-end">
      <section
        className="bento-home glass-card bento-tile w-full min-w-0 max-w-md rounded-[28px] px-6 py-8 sm:px-8"
        aria-labelledby="welcome-title"
      >
        <h1
          id="welcome-title"
          className="min-w-0 text-balance text-[clamp(1.75rem,4vw,2.125rem)] leading-tight break-words text-emerald"
        >
          {name}
        </h1>
        <p className="mt-3 max-w-[40ch] text-base leading-relaxed text-[var(--emerald-ink)]">{line}</p>
        {alert ? (
          <p className="mt-4 text-sm leading-relaxed text-[var(--color-destructive)]" role="alert">
            {alert}
          </p>
        ) : null}
        <a href="/api/auth/google?from=welcome" className={`${loginClass} mt-8`}>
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
      </div>
    </div>
  );
}
