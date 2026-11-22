"use client";

import { useApp } from "@/components/app-state";
import { Button, Card } from "@/components/ui";
import { deleteQueueItem } from "@/lib/offline/db";

const statusLabel = {
  queued: "รอซิงก์",
  processing: "กำลังซิงก์",
  synced: "เขียนลงชีตแล้ว",
  failed: "ซิงก์ไม่สำเร็จ",
} as const;

export function HomeQueueStrip({
  activeId,
  onSelect,
  bare = false,
}: {
  activeId: string;
  onSelect: (id: string) => void;
  bare?: boolean;
}) {
  const Shell = bare ? "div" : Card;
  const app = useApp();
  const recent = app.items.slice(0, 5);

  if (recent.length === 0) {
    return (
      <Shell className="space-y-1">
        {!bare ? <h2 className="font-normal">คิวเอกสาร</h2> : null}
        <p className="text-sm text-muted">ยังไม่มีเอกสาร — เริ่มจากขั้นที่ 1</p>
      </Shell>
    );
  }

  return (
    <Shell className="space-y-2">
      {!bare ? <h2 className="font-normal">คิวเอกสาร</h2> : null}
      <ul className="max-h-[min(24rem,50vh)] space-y-2 overflow-y-auto overscroll-contain">
        {recent.map((item) => (
          <li key={item.id} className="glass-chip rounded-2xl p-3">
            <div className="flex items-start justify-between gap-2">
              <button type="button" className="min-h-11 text-left" onClick={() => onSelect(item.id)}>
                <p className="font-normal">{item.draft.supplierName || item.fileName || "เอกสารใหม่"}</p>
                <p className="text-sm text-muted">
                  {statusLabel[item.status]} · <span className="num">{item.draft.lines.length}</span> รายการ
                </p>
              </button>
              <Button
                variant="quiet"
                onClick={() => void deleteQueueItem(item.id).then(() => app.refreshQueue())}
              >
                ลบ
              </Button>
            </div>
            {item.id === activeId ? <p className="mt-1 text-sm text-emerald">กำลังแก้ในขั้นที่ 2</p> : null}
          </li>
        ))}
      </ul>
    </Shell>
  );
}