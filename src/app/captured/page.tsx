import type { Metadata } from "next";
import { CapturedScreen } from "@/components/captured-screen";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "ข้อมูลใบ",
  description: `${brand.description} ดูหัวใบเสนอราคาและบิลที่บันทึกลงชีต`,
};

export default function CapturedPage() {
  return <CapturedScreen />;
}