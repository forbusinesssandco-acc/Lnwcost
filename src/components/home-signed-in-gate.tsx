"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useApp } from "@/components/app-state";
import { useLoginRevealBlocksShell } from "@/components/login-reveal-splash";

/** หน้าหลัก — ต้องมีเซสชัน Google ก่อน */
export function HomeSignedInGate({ children }: { children: ReactNode }) {
  const app = useApp();
  const router = useRouter();
  const blocking = useLoginRevealBlocksShell();

  useEffect(() => {
    if (app.ready && !app.signedIn) router.replace("/welcome");
  }, [app.ready, app.signedIn, router]);

  if (!app.ready) return blocking ? null : <p className="text-muted">กำลังโหลด…</p>;
  if (!app.signedIn) {
    return blocking ? null : <p className="text-muted">กำลังเปิดหน้าเข้าสู่ระบบ…</p>;
  }

  return <>{children}</>;
}