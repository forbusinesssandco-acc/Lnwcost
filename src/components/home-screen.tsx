"use client";

import Link from "next/link";
import { useApp } from "@/components/app-state";
import { PriceTicket } from "@/components/price-ticket";

export function HomeScreen({ description }: { description: string }) {
  const app = useApp();
  const waiting = app.items.filter((item) => item.status === "queued" || item.status === "failed").length;
  return (
    <div className="pt-6">
      <p className="text-sm font-medium text-emerald">ราคาต่อหน่วย</p>
      <h1 className="mt-2 max-w-sm text-[2rem] leading-tight font-medium">บิลไหนถูกกว่า เมื่อคิดเป็นหน่วยเดียวกัน</h1>
      <p className="mt-3 max-w-md text-muted">{description}</p>
      <div className="mt-6 max-w-xs">
        <PriceTicket display="—" unit="หน่วยมาตรฐาน" tone="plain" />
      </div>
      <div className="mt-6 grid gap-3">
        <Link
          href="/capture"
          className="spring flex min-h-12 w-full items-center justify-center rounded-2xl bg-emerald px-4 font-medium text-white touch-manipulation"
        >
          ถ่ายหรือนำเข้าบิล
        </Link>
        <Link
          href="/queue"
          className="spring flex min-h-12 w-full items-center justify-center rounded-2xl border border-line bg-white px-4 font-medium text-ink touch-manipulation"
        >
          คิวที่ยังไม่ซิงก์ {waiting > 0 ? `(${waiting})` : ""}
        </Link>
      </div>
      <p className="mt-6 text-sm text-muted">
        {app.online ? "พร้อมซิงก์เมื่อยอดตรงบิล" : "ออฟไลน์อยู่ เอกสารจะอยู่ในเครื่องก่อน"}
      </p>
    </div>
  );
}
