import { Suspense } from "react";
import type { Metadata } from "next";
import { WelcomeScreen } from "@/components/welcome-screen";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "เข้าสู่ระบบ",
  description: brand.description || "เข้าสู่ระบบเพื่อเทียบราคาต่อหน่วย",
};

function WelcomeFallback() {
  return (
    <div className="welcome-screen flex min-h-dvh items-center justify-center px-4">
      <p className="text-[var(--emerald-ink)]">กำลังโหลด…</p>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<WelcomeFallback />}>
      <WelcomeScreen />
    </Suspense>
  );
}
