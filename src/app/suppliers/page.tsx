import type { Metadata } from "next";
import { CapturedScreen } from "@/components/captured-screen";
import { brand } from "@/config/brand";
import { SUPPLIER_LABEL } from "@/constants/supplier-display";

export const metadata: Metadata = {
  title: SUPPLIER_LABEL,
  description: `${brand.description} ดูซัพพลายเออร์จากใบเสนอราคาและบิลในชีต`,
};

export default function SuppliersPage() {
  return <CapturedScreen />;
}