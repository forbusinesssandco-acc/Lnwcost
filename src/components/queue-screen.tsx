"use client";

import Link from "next/link";
import { useApp } from "@/components/app-state";
import { Button, Card } from "@/components/ui";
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
    <div className="space-y-4 pt-5">
      <h1 className="text-2xl font-medium">คิวของบัญชีนี้</h1>
      <p className="text-sm text-muted">คิวแยกตามบัญชี Google ข้อมูลหลักอยู่ที่ชีต ไม่ได้อยู่ในเครื่อง</p>
      {app.items.length === 0 ? <p>ยังไม่มีเอกสารในคิวของบัญชีนี้</p> : null}
      {app.items.map((item) => (
        <Card key={item.id} className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium">{item.draft.supplierName || item.fileName || "เอกสารไม่มีชื่อ"}</p>
              <p className="text-sm text-muted">{statusLabel[item.status]}</p>
            </div>
            <p className="num text-sm">{item.draft.lines.length} รายการ</p>
          </div>
          {item.error ? <p className="text-sm text-amber">{item.error}</p> : null}
          <div className="flex gap-2">
            <Link href={`/review?id=${encodeURIComponent(item.id)}`} className="spring min-h-11 flex-1 rounded-2xl bg-emerald px-3 py-3 text-center text-white">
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
