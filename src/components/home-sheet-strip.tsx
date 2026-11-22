"use client";

import { useState } from "react";
import { useApp } from "@/components/app-state";
import { Button, Card, Field, TextInput } from "@/components/ui";

export function HomeSheetStrip() {
  const app = useApp();
  const [sheetInput, setSheetInput] = useState("");
  const [message, setMessage] = useState("");

  if (!app.signedIn) {
    return (
      <Card className="space-y-2">
        <h2 className="font-normal">บัญชีและชีต</h2>
        <p className="text-sm text-muted">เข้าสู่ระบบ Google ก่อนซิงก์ — ทำได้ที่ตั้งค่าหรือปุ่มด้านล่าง</p>
        <a
          href="/api/auth/google"
          className="glass-btn glass-btn-emphasis spring flex min-h-12 items-center justify-center rounded-[1.25rem] px-4 touch-manipulation"
        >
          เข้าสู่ระบบด้วย Google
        </a>
      </Card>
    );
  }

  if (app.spreadsheetId) {
    return (
      <Card className="space-y-1">
        <h2 className="font-normal">ชีตหลักพร้อมใช้</h2>
        <p className="text-sm text-muted">ซิงก์ในขั้นที่ 2 จะเขียนลงชีตนี้โดยอัตโนมัติ</p>
      </Card>
    );
  }

  async function createSheet() {
    const response = await fetch("/api/sheets/create", { method: "POST" });
    const data = (await response.json()) as { error?: string; spreadsheetId?: string; title?: string };
    if (!response.ok || !data.spreadsheetId) {
      setMessage(data.error ?? "สร้างชีตไม่สำเร็จ");
      return;
    }
    app.setSpreadsheetId(data.spreadsheetId);
    setMessage(`สร้างชีต ${data.title ?? ""} แล้ว`);
  }

  async function connectSheet() {
    const response = await fetch("/api/sheets/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input: sheetInput }),
    });
    const data = (await response.json()) as { error?: string; spreadsheetId?: string };
    if (!response.ok || !data.spreadsheetId) {
      setMessage(data.error ?? "เชื่อมชีตไม่สำเร็จ");
      return;
    }
    app.setSpreadsheetId(data.spreadsheetId);
    setMessage("เชื่อมชีตแล้ว พร้อมซิงก์");
  }

  return (
    <Card className="space-y-3">
      <h2 className="font-normal">เชื่อมชีตหลัก (ครั้งแรก)</h2>
      <p className="text-sm text-muted">หนึ่งธุรกิจต่อหนึ่งชีต — self-healing เพิ่มคอลัมน์ที่ขาด</p>
      <Button onClick={() => void createSheet()}>สร้างชีตใหม่จากแม่แบบ</Button>
      <Field label="หรือวางลิงก์ชีตเดิม">
        <TextInput value={sheetInput} onChange={(event) => setSheetInput(event.target.value)} placeholder="ลิงก์ Google Sheet" />
      </Field>
      <Button variant="quiet" onClick={() => void connectSheet()}>
        เชื่อมชีตนี้
      </Button>
      {message ? <p className="text-sm">{message}</p> : null}
    </Card>
  );
}