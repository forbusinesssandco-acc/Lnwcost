"use client";

import { useEffect, useId, useState } from "react";
import { useApp } from "@/components/app-state";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";
import {
  BentoTile,
  Button,
  Field,
  IconActionButton,
  PageHeader,
  TextInput,
} from "@/components/ui";

export function SettingsScreen() {
  const app = useApp();
  const [sheetInput, setSheetInput] = useState("");
  const [sheetConnectOpen, setSheetConnectOpen] = useState(false);
  const sheetConnectTitleId = useId();
  const [message, setMessage] = useState(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("error") === "oauth"
      ? "เข้าสู่ระบบไม่สำเร็จ ตรวจ Google OAuth และ SESSION_SECRET บนเซิร์ฟเวอร์"
      : "",
  );
  const [owner, setOwner] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!app.signedIn || !app.spreadsheetId) return;
    void fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(app.spreadsheetId)}&view=owner`)
      .then((response) => response.json())
      .then((data: { ownerEmail?: string; error?: string }) => {
        if (data.error) setMessage(data.error);
        setOwner(data.ownerEmail ?? "");
      });
  }, [app.signedIn, app.spreadsheetId]);

  async function createSheet() {
    const response = await fetch("/api/sheets/create", { method: "POST" });
    const data = (await response.json()) as { error?: string; spreadsheetId?: string; title?: string };
    if (!response.ok || !data.spreadsheetId) {
      setMessage(data.error ?? "สร้างชีตไม่สำเร็จ");
      return;
    }
    app.setSpreadsheetId(data.spreadsheetId);
    setMessage(`สร้างชีต ${data.title ?? ""} แล้ว ใส่หัวคอลัมน์ครบ 4 แท็บ`);
  }

  async function connectSheet() {
    const response = await fetch("/api/sheets/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input: sheetInput }),
    });
    const data = (await response.json()) as {
      error?: string;
      spreadsheetId?: string;
      createdTabs?: string[];
      addedHeaders?: number;
      ownerEmail?: string;
    };
    if (!response.ok || !data.spreadsheetId) {
      setMessage(data.error ?? "เชื่อมชีตไม่สำเร็จ");
      return;
    }
    app.setSpreadsheetId(data.spreadsheetId);
    setOwner(data.ownerEmail ?? "");
    const added = (data.createdTabs?.length ?? 0) + (data.addedHeaders ?? 0);
    setMessage(added > 0 ? "เติมแท็บหรือคอลัมน์ที่ขาดแล้ว ไม่ลบข้อมูลเดิม" : "ชีตนี้พร้อมใช้");
    setSheetConnectOpen(false);
  }

  async function exportExcel() {
    if (!app.spreadsheetId || exporting) return;
    setExporting(true);
    try {
      const response = await fetch(`/api/sheets/export?spreadsheetId=${encodeURIComponent(app.spreadsheetId)}`);
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        setMessage(data?.error ?? "ส่งออกไม่สำเร็จ");
        return;
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/)?.[1];
      const plain = disposition.match(/filename="([^"]+)"/)?.[1];
      const filename = encoded ? decodeURIComponent(encoded) : plain || "procurement-export.xlsx";
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.rel = "noopener";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      setMessage("ส่งออกไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="bento-home bento-settings pb-6 md:pb-8">
      <BentoTile plain span="bento-span-6">
        <PageHeader title="ตั้งค่า" icon={UiIcons.settings} />
      </BentoTile>

      <BentoTile span="bento-span-6" className="space-y-2">
        <div className="flex items-center gap-3">
          <span className="inline-flex shrink-0 text-ink" aria-hidden>
            <LucideGlyph icon={UiIcons.fileSheet} size={22} />
          </span>
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h2 className="shrink-0 font-normal">ชีตหลัก</h2>
            {owner ? (
              <span className="min-w-0 max-w-full truncate text-xs text-muted">
                เจ้าของ <span className="num">{owner}</span>
              </span>
            ) : null}
          </div>
        </div>
        <div className={`grid gap-2 ${app.spreadsheetId ? "grid-cols-3" : "grid-cols-2"}`}>
          <IconActionButton
            emphasis
            disabled={!app.signedIn}
            icon={UiIcons.plus}
            label="สร้างชีต"
            onClick={() => void createSheet()}
          />
          <IconActionButton
            disabled={!app.signedIn}
            icon={UiIcons.fileSheet}
            label="เชื่อมชีต"
            aria-haspopup="dialog"
            aria-expanded={sheetConnectOpen}
            onClick={() => setSheetConnectOpen(true)}
          />
          {app.spreadsheetId ? (
            <IconActionButton
              disabled={exporting}
              icon={UiIcons.fileSpreadsheet}
              label={exporting ? "กำลังส่งออก" : "ส่งออก Excel"}
              onClick={() => void exportExcel()}
            />
          ) : null}
        </div>
        {!app.configured ? <p className="text-xs text-amber">ยังไม่ตั้ง OAuth</p> : null}
      </BentoTile>

      {message ? (
        <BentoTile plain span="bento-span-6">
          <p className="glass-chip rounded-2xl p-4 text-sm">{message}</p>
        </BentoTile>
      ) : null}

      <DismissibleOverlay
        open={sheetConnectOpen}
        onDismiss={() => setSheetConnectOpen(false)}
        contentClassName="mx-auto w-full max-w-[min(24rem,calc(100%-0.5rem))]"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={sheetConnectTitleId}
          className="glass-card space-y-4 rounded-3xl p-4 sm:p-5"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex shrink-0 text-ink" aria-hidden>
              <LucideGlyph icon={UiIcons.fileSheet} size={22} />
            </span>
            <div className="min-w-0">
              <h2 id={sheetConnectTitleId} className="font-normal">
                เชื่อมชีต
              </h2>
              <p className="text-xs text-muted">วางลิงก์หรือรหัสจาก Google Sheet</p>
            </div>
          </div>
          <Field label="ลิงก์หรือรหัสชีต">
            <TextInput
              autoFocus
              value={sheetInput}
              onChange={(event) => setSheetInput(event.target.value)}
              placeholder="ลิงก์ Google Sheet"
              onKeyDown={(event) => {
                if (event.key === "Enter") void connectSheet();
              }}
            />
          </Field>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="quiet" className="min-h-11" onClick={() => setSheetConnectOpen(false)}>
              ยกเลิก
            </Button>
            <Button type="button" className="min-h-11" disabled={!app.signedIn} onClick={() => void connectSheet()}>
              เชื่อมต่อ
            </Button>
          </div>
        </div>
      </DismissibleOverlay>
    </div>
  );
}
