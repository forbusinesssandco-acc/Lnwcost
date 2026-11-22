"use client";

import { Button } from "@/components/ui";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="page-enter space-y-4 pt-6" role="alert">
      <h1 className="text-2xl">เปิดหน้านี้ไม่สำเร็จ</h1>
      <p className="text-muted">ลองอีกครั้งได้ ถ้ายังไม่ได้ ให้กลับไปหน้าหลักแล้วทำรายการใหม่</p>
      <Button onClick={reset}>ลองอีกครั้ง</Button>
    </div>
  );
}