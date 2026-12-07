import type { Metadata } from "next";
import { TermsProse } from "@/components/legal/terms-prose";

export const metadata: Metadata = {
  title: "ข้อกำหนดการใช้งาน",
  description: "เงื่อนไขการใช้แอปเทียบราคาต่อหน่วยและซิงก์กับ Google Sheet ของคุณ",
};

export default function Page() {
  return <TermsProse className="pt-6 pb-8" />;
}