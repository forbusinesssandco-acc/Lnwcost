import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewScreen } from "@/components/review-screen";

export const metadata: Metadata = {
  title: "ตรวจยอด",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <Suspense fallback={<p className="pt-6 text-muted">กำลังเปิดรายการ</p>}>
      <ReviewScreen />
    </Suspense>
  );
}
