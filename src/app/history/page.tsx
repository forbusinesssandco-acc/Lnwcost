import type { Metadata } from "next";
import { HistoryScreen } from "@/components/history-screen";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "ประวัติบิล",
  description: `${brand.description} — อ่านประวัติใบเสนอราคาและบิลจากชีตหลัก`,
};

export default function HistoryPage() {
  return <HistoryScreen />;
}