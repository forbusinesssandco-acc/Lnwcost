import type { Metadata } from "next";
import { PrivacyProse } from "@/components/legal/privacy-prose";

export const metadata: Metadata = {
  title: "นโยบายความเป็นส่วนตัว",
  description:
    "วิธีที่แอปประมวลผลข้อมูลจัดซื้อ ข้อมูลหลักอยู่ในบัญชี Google และชีตของคุณ",
};

export default function Page() {
  return <PrivacyProse className="pt-6 pb-8" />;
}