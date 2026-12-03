"use client";

import { useParams } from "next/navigation";
import { ProjectDetailScreen } from "@/components/project-detail-screen";

function titleFromParams(raw: string | string[] | undefined): string {
  if (!raw) return "";
  const value = Array.isArray(raw) ? raw[0] ?? "" : raw;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function ProjectDetailRoute() {
  const params = useParams();
  const title = titleFromParams(params.title);
  if (!title) {
    return <p className="text-sm text-muted">ไม่พบ Project</p>;
  }
  return <ProjectDetailScreen title={title} />;
}