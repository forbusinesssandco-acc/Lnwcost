"use client";

import Link from "next/link";
import { useApp } from "@/components/app-state";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { Card, EmptyState, PageHeader, PrimaryCtaLink, focusRing } from "@/components/ui";
import { deleteQueueItem } from "@/lib/offline/db";

const statusLabel = {
  queued: "รอซิงก์",
  processing: "กำลังซิงก์",
  synced: "เขียนลงชีตแล้ว",
  failed: "ซิงก์ไม่สำเร็จ",
} as const;

export function QueueScreen() {
  const app = useApp();
  return (
    <div className="page-enter space-y-4">
      <PageHeader title="คิว" hint="ซิงก์เข้าชีต" icon={UiIcons.queue} />
      {app.items.length === 0 ? (
        <EmptyState
          title="คิวว่าง"
          description="อัปโหลดบิลใหม่"
          icon={UiIcons.recordBill}
          action={<PrimaryCtaLink href="/capture">อัปโหลด</PrimaryCtaLink>}
        />
      ) : null}
      {app.items.map((item) => (
        <Card key={item.id} className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-normal">{item.draft.supplierName || item.fileName || "เอกสารไม่มีชื่อ"}</p>
              <p className="text-sm text-muted">{statusLabel[item.status]}</p>
            </div>
            <p className="num text-sm">{item.draft.lines.length} รายการ</p>
          </div>
          {item.error ? <p className="text-sm text-amber">{item.error}</p> : null}
          <div className="grid grid-cols-2 gap-2">
            <Link
              href={`/review?id=${encodeURIComponent(item.id)}`}
              className={`glass-btn glass-btn-emphasis spring flex min-h-[4.5rem] flex-col items-center justify-center gap-1 rounded-[1.25rem] touch-manipulation ${focusRing}`}
            >
              <LucideGlyph icon={UiIcons.review} size={22} />
              <span className="text-xs text-muted">ตรวจยอด</span>
            </Link>
            <button
              type="button"
              className={`glass-btn glass-btn-quiet spring flex min-h-[4.5rem] flex-col items-center justify-center gap-1 rounded-[1.25rem] touch-manipulation ${focusRing}`}
              onClick={() => void deleteQueueItem(item.id).then(() => app.refreshQueue())}
            >
              <span className="text-lg leading-none text-amber" aria-hidden>
                ×
              </span>
              <span className="text-xs text-muted">ลบ</span>
            </button>
          </div>
        </Card>
      ))}
    </div>
  );
}