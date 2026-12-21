import type { Metadata } from "next";
import { ProjectsScreen } from "@/components/projects-screen";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "โปรเจกต์",
  description: `${brand.description} จัดการแท็บงานและส่วนบวกเพิ่มในชีต`,
};

export default function ProjectsPage() {
  return <ProjectsScreen />;
}