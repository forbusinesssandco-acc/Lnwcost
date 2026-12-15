"use client";

import type { ReactNode } from "react";
import { UiIcons } from "@/components/icons";
import { BentoTile, SectionHead } from "@/components/ui-surface";

export function HomeWorkspacePanelLive({
  primaryActions,
  blankDocActions: blankDocNodes,
  onPrefetchSalesDocEditors,
}: {
  primaryActions: ReactNode;
  blankDocActions: ReactNode;
  onPrefetchSalesDocEditors?: () => void;
}) {
  return (
    <BentoTile span="bento-span-6" className="home-workspace-panel">
      <SectionHead
        icon={UiIcons.uploadFile}
        title="นำเข้าและเปรียบเทียบ"
        hint="PDF รูป หรือไฟล์ Office"
      />
      <div className="home-primary-actions">{primaryActions}</div>
      <hr className="home-section-rule" />
      <SectionHead
        icon={UiIcons.blankDoc}
        title="สร้างเอกสารเปล่า"
        hint="บันทึกแถวในชีตและไฟล์ใน Drive"
      />
      <div className="home-secondary-actions home-doc-actions" onPointerEnter={onPrefetchSalesDocEditors}>
        {blankDocNodes}
      </div>
    </BentoTile>
  );
}