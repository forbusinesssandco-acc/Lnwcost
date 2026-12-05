import type { Metadata } from "next";
import { TrashScreen } from "@/components/trash-screen";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "ถังขยะ",
  description: `${brand.description} กู้คืนใบที่ยกเลิกบันทึกภายใน 30 วัน`,
};

export default function TrashPage() {
  return <TrashScreen />;
}