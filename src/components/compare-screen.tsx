"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app-state";
import { PriceTicket } from "@/components/price-ticket";
import { Button, Card, EmptyState, PageHeader, PrimaryCtaLink } from "@/components/ui";
import { analyzePrices, type PriceGroup, type PriceOffer } from "@/lib/compare";

export function CompareScreen() {
  const app = useApp();
  const [groups, setGroups] = useState<PriceGroup[]>([]);
  const [message, setMessage] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);

  useEffect(() => {
    if (!app.signedIn || !app.spreadsheetId) return;
    let cancelled = false;
    void (async () => {
      const response = await fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(app.spreadsheetId)}`);
      const data = (await response.json().catch(() => ({}))) as { error?: string; offers?: PriceOffer[] };
      if (cancelled) return;
      if (!response.ok) {
        setMessage(data.error ?? "อ่านประวัติราคาไม่สำเร็จ");
        return;
      }
      setGroups(analyzePrices(data.offers ?? []));
      setMessage("");
    })();
    return () => {
      cancelled = true;
    };
  }, [app.signedIn, app.spreadsheetId]);

  async function askAi() {
    if (!app.consent.match) {
      setMessage("เปิดสวิตช์แนะนำจับคู่สินค้าก่อน จึงจะส่งชื่อรายการให้ AI");
      return;
    }
    const lines = groups.map((group) => ({ name: group.title, unit: group.standardUnit }));
    const response = await fetch("/api/match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consent: { match: true }, lines, catalog: lines }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
      suggestions?: { lineName: string; suggestion: string }[];
    };
    if (!response.ok) {
      setMessage(data.error ?? "ขอคำแนะนำไม่สำเร็จ");
      return;
    }
    setSuggestions((data.suggestions ?? []).map((item) => `${item.lineName} อาจเป็นรายการเดียวกับ ${item.suggestion}`));
  }

  if (!app.signedIn || !app.spreadsheetId) {
    return (
      <div className="page-enter space-y-4">
        <PageHeader title="เทียบราคา" lead="เชื่อมบัญชี Google และชีตหลักก่อน ราคาในชีตเป็นข้อมูลหลัก" />
        <EmptyState
          title="ยังไม่ได้เชื่อมชีต"
          description="เข้าสู่ระบบและสร้างหรือเชื่อมชีตหลักในการตั้งค่า แล้วซิงก์บิลเข้าไปก่อน"
          action={<PrimaryCtaLink href="/settings">ไปตั้งค่า</PrimaryCtaLink>}
        />
      </div>
    );
  }

  return (
    <div className="page-enter space-y-4">
      <PageHeader
        title="เทียบราคา"
        lead="จับคู่ในแอปจากชื่อและหน่วยมาตรฐาน ตัวเลขมาจากสูตร ไม่ได้ให้ AI คำนวณ"
      />
      {message ? (
        <Card className="status-chip-warn border">
          <p className="text-sm">{message}</p>
        </Card>
      ) : null}
      {groups.length === 0 ? (
        <EmptyState
          title="ยังไม่มีประวัติราคา"
          description="บันทึกและซิงก์บิลเข้าชีตก่อน แล้วกลับมาเทียบราคาต่อหน่วย"
          action={<PrimaryCtaLink href="/capture">บันทึกบิล</PrimaryCtaLink>}
        />
      ) : null}
      {groups.map((group) => (
        <Card key={`${group.title}-${group.standardUnit}`} className="space-y-3">
          <h2 className="font-normal">{group.title}</h2>
          <p className="text-sm text-muted">หน่วยมาตรฐาน {group.standardUnit}</p>
          {group.rows.map((row) => (
            <div key={row.supplierId} className="grid grid-cols-[1fr_auto] items-center gap-3">
              <p>{row.supplierName}</p>
              <PriceTicket
                price={row.unitPrice}
                unit={group.standardUnit}
                tone={row.supplierId === group.bestSupplierId ? "best" : row.increased ? "up" : "plain"}
              />
            </div>
          ))}
        </Card>
      ))}
      {suggestions.map((line) => <p key={line} className="text-sm">{line}</p>)}
      <Button variant="quiet" onClick={() => void askAi()}>ขอให้ AI แนะนำคู่สินค้า</Button>
    </div>
  );
}
