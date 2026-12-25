"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { QuickReviewPanel } from "@/components/quick-review-panel";
import { UiIcons } from "@/components/icons";
import { PageHeader } from "@/components/ui";

export function ReviewScreen() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();

  useEffect(() => {
    if (!id) router.replace("/");
  }, [id, router]);

  if (!id) {
    return <p className="pt-6 text-xs text-muted">กลับหน้าหลัก…</p>;
  }

  return (
    <div className="space-y-4 pt-2 md:pt-0">
      <PageHeader title="ตรวจสอบรายละเอียด" icon={UiIcons.review} />
      <QuickReviewPanel queueId={id} layout="page" onLeave={() => router.push("/")} />
    </div>
  );
}