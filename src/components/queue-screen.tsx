"use client";

import Link from "next/link";
import { useApp } from "@/components/app-state";
import { Button, Card, EmptyState, PageHeader, PrimaryCtaLink, focusRing } from "@/components/ui";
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
      <PageHeader title="คิวของบัญชีนี้" lead="คิวแยกตามบัญชี Google ข้อมูลหลักอยู่ที่ชีต ไม่ได้อยู่ในเครื่อง" />
      {app.items.length === 0 ? (
        <EmptyState
          title="คิวว่าง"
          description="ถ่ายหรือนำเข้าบิลใหม่ได้จากหน้าบันทึก เอกสารจะอยู่ในคิวจนกว่าจะซิงก์สำเร็จ"
          action={<PrimaryCtaLink href="/capture">บันทึกบิล</PrimaryCtaLink>}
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
          <div className="flex gap-2">
            <Link
              href={`/review?id=${encodeURIComponent(item.id)}`}
              className={`interactive-liquid interactive-liquid-raised spring flex min-h-11 min-w-11 flex-1 items-center justify-center rounded-[1.25rem] px-3 py-3 text-center touch-manipulation ${focusRing}`}
            >
              เปิดตรวจยอด
            </Link>
            <Button
              variant="quiet"
              onClick={() => void deleteQueueItem(item.id).then(() => app.refreshQueue())}
            >
              ลบจากเครื่อง
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
}
