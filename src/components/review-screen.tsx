"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { QuickReviewPanel } from "@/components/quick-review-panel";
import { PageHeader } from "@/components/ui";

export function ReviewScreen() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();

  useEffect(() => {
    if (!id) router.replace("/");
  }, [id, router]);

  if (!id) {
    return <p className="pt-6 text-muted">กำลังไปหน้าหลัก…</p>;
  }

  return (
    <div className="page-enter space-y-4 pt-2 md:pt-0">
      <PageHeader title="ตรวจยอด" lead="แก้รายการและยอดให้ตรงบิลก่อนซิงก์เข้าชีต" />
      <QuickReviewPanel queueId={id} layout="page" />
    </div>
  );
}