"use client";

import { Button } from "@/components/ui";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="space-y-4 pt-6" role="alert">
      <h1 className="text-2xl">เปิดหน้านี้ไม่สำเร็จ</h1>
      <p className="text-muted">ลองอีกครั้ง หรือกลับหน้าหลักแล้วเริ่มใหม่</p>
      <Button onClick={reset}>ลองอีกครั้ง</Button>
    </div>
  );
}