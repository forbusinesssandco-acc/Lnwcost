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
    if (!id) router.replace("/queue");
  }, [id, router]);

  if (!id) {
    return <p className="pt-6 text-xs text-muted">ไปคิว…</p>;
  }

  return (
    <div className="page-enter space-y-4 pt-2 md:pt-0">
      <PageHeader title="ตรวจยอด" hint="แก้แล้วซิงก์" icon={UiIcons.review} />
      <QuickReviewPanel queueId={id} layout="page" />
    </div>
  );
}