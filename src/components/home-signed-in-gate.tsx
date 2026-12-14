"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useApp } from "@/components/app-state";

/** หน้าหลัก — ต้องมีเซสชัน Google ก่อน */
export function HomeSignedInGate({ children }: { children: ReactNode }) {
  const app = useApp();
  const router = useRouter();

  useEffect(() => {
    if (app.ready && !app.signedIn) router.replace("/welcome");
  }, [app.ready, app.signedIn, router]);

  if (!app.ready) return <p className="text-muted">กำลังโหลด…</p>;
  if (!app.signedIn) {
    return <p className="text-muted">กำลังเปิดหน้าเข้าสู่ระบบ…</p>;
  }

  return children;
}