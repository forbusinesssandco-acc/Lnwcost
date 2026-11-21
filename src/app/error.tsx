"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="space-y-3 pt-6">
      <h1 className="text-2xl font-medium">เปิดหน้านี้ไม่สำเร็จ</h1>
      <p>ลองอีกครั้งได้ ถ้ายังไม่ได้ ให้กลับไปหน้าหลักแล้วทำรายการใหม่</p>
      <button type="button" className="spring min-h-12 rounded-2xl bg-emerald px-4 text-white" onClick={reset}>
        ลองอีกครั้ง
      </button>
    </div>
  );
}
