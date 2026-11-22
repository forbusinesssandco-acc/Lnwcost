"use client";

import { useApp } from "@/components/app-state";
import { HomeComparePanel } from "@/components/home-compare-panel";
import { UiIcons } from "@/components/icons";
import { Card, EmptyState, PageHeader, PrimaryCtaLink } from "@/components/ui";
import { usePriceGroups } from "@/hooks/usePriceGroups";

export function CompareScreen() {
  const app = useApp();
  const { groups, message, loading, refresh } = usePriceGroups();

  if (!app.signedIn || !app.spreadsheetId) {
    return (
      <div className="page-enter space-y-4">
        <PageHeader title="เทียบราคา" hint="เชื่อมชีตก่อน" icon={UiIcons.chart} />
        <EmptyState
          title="ยังไม่ได้เชื่อมชีต"
          description="ตั้งค่าชีตหลัก"
          icon={UiIcons.settings}
          action={<PrimaryCtaLink href="/settings" icon={UiIcons.settings}>ตั้งค่า</PrimaryCtaLink>}
        />
      </div>
    );
  }

  return (
    <div className="page-enter space-y-4">
      <PageHeader title="เทียบราคา" hint="ราคาต่อหน่วยจากชีต" icon={UiIcons.chart} />
      {message ? (
        <Card className="status-chip-warn border">
          <p className="text-sm">{message}</p>
        </Card>
      ) : null}
      {groups.length === 0 ? (
        <EmptyState
          title="ยังไม่มีราคา"
          description="อัปโหลดแล้วซิงก์"
          icon={UiIcons.recordBill}
          action={<PrimaryCtaLink href="/capture">อัปโหลด</PrimaryCtaLink>}
        />
      ) : (
        <HomeComparePanel groups={groups} message="" loading={loading} refresh={refresh} bare showAll />
      )}
    </div>
  );
}