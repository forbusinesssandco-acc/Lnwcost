"use client";

import type { ReactNode } from "react";
import { UiIcons, type LucideIcon } from "@/components/icons";
import { BentoTile, IconActionButton, SectionHead } from "@/components/ui-surface";
import { useApp } from "@/components/app-state";
import { useHomeWorkspaceLiveSnapshot } from "@/hooks/use-home-workspace-live";

const blankDocActions: { icon: LucideIcon; label: string; iconClassName: string }[] = [
  { icon: UiIcons.docPo, label: "ใบสั่งซื้อ", iconClassName: "home-doc-icon home-doc-icon--po" },
  { icon: UiIcons.docQuote, label: "ใบเสนอราคา", iconClassName: "home-doc-icon home-doc-icon--quote" },
  { icon: UiIcons.docTaxInvoice, label: "ใบกำกับภาษี", iconClassName: "home-doc-icon home-doc-icon--inv" },
  { icon: UiIcons.docDeliveryNote, label: "ใบส่งสินค้า", iconClassName: "home-doc-icon home-doc-icon--dn" },
  { icon: UiIcons.issueDoc, label: "ใบแจ้งหนี้", iconClassName: "home-doc-icon home-doc-icon--ivi" },
  { icon: UiIcons.docBilling, label: "ใบวางบิล", iconClassName: "home-doc-icon home-doc-icon--bn" },
  { icon: UiIcons.docReceipt, label: "ใบเสร็จรับเงิน", iconClassName: "home-doc-icon home-doc-icon--rcpt" },
];

const previewBtnProps = { tabIndex: -1, "aria-hidden": true as const };


export function HomeWorkspacePanelPreview() {
  const app = useApp();
  const live = useHomeWorkspaceLiveSnapshot();
  const showLive = app.ready && app.signedIn;

  return (
    <BentoTile span="bento-span-6" className="home-workspace-panel">
      <SectionHead
        icon={UiIcons.uploadFile}
        title="นำเข้าและเปรียบเทียบ"
        hint="PDF รูป หรือไฟล์ Office"
      />
      <div className="home-primary-actions">
        <IconActionButton
          emphasis
          icon={UiIcons.uploadFile}
          iconClassName="text-emerald"
          label="อัปโหลดไฟล์"
          className="home-bento-action-btn"
          {...previewBtnProps}
        />
        <IconActionButton
          emphasis={showLive && live.quickCompareOpen}
          icon={UiIcons.quickCompare}
          iconClassName="text-emerald"
          label="เทียบราคา"
          className="home-bento-action-btn"
          {...previewBtnProps}
        />
        <IconActionButton
          emphasis
          icon={UiIcons.camera}
          iconClassName="text-emerald"
          label="ถ่ายรูปบิล"
          className="home-bento-action-btn"
          {...previewBtnProps}
        />
      </div>
      {showLive && live.uploadMessage ? (
        <p className="text-sm leading-relaxed text-[var(--amber-ink)]">{live.uploadMessage}</p>
      ) : null}
      <hr className="home-section-rule" />
      <SectionHead
        icon={UiIcons.blankDoc}
        title="สร้างเอกสารเปล่า"
        hint="บันทึกแถวในชีตและไฟล์ใน Drive"
      />
      <div className="home-secondary-actions home-doc-actions">
        {blankDocActions.map((action) => (
          <IconActionButton
            key={action.label}
            icon={action.icon}
            iconClassName={action.iconClassName}
            label={action.label}
            className="home-doc-action-btn"
            {...previewBtnProps}
          />
        ))}
      </div>
    </BentoTile>
  );
}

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
