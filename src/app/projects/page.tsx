import type { Metadata } from "next";
import { ProjectsScreen } from "@/components/projects-screen";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "Project",
  description: `${brand.description} จัดการแท็บงานและมาร์กอัปในชีต`,
};

export default function ProjectsPage() {
  return <ProjectsScreen />;
}