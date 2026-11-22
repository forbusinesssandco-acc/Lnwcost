import type { Metadata } from "next";
import { SuppliersScreen } from "@/components/suppliers-screen";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "ซัพพลายเออร์",
  description: `${brand.description} — รายชื่อซัพพลายเออร์จากชีตหลัก`,
};

export default function SuppliersPage() {
  return <SuppliersScreen />;
}