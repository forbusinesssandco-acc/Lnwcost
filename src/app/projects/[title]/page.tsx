import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectDetailRoute } from "@/components/project-detail-route";

export const metadata: Metadata = {
  title: "โปรเจกต์",
};

export default function ProjectDetailPage() {
  return (
    <Suspense fallback={<p className="pt-6 text-muted">กำลังเปิด…</p>}>
      <ProjectDetailRoute />
    </Suspense>
  );
}