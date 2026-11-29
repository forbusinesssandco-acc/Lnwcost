import type { Metadata } from "next";
import { IssuedDocumentsScreen } from "@/components/issued-documents-screen";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "เอกสารที่สร้าง",
  description: `${brand.description} รายการ PDF ที่บันทึกลงชีตและ Google Drive`,
};

export default function DocumentsPage() {
  return <IssuedDocumentsScreen />;
}