"use client";

import { useEffect } from "react";

/** โหลด chunk หน้าหลักทันทีที่ gate เปิด — ไม่รอ dynamic ของ HomeScreen */
export function HomeRevealMount() {
  useEffect(() => {
    void import("@/components/home-screen");
  }, []);
  return null;
}