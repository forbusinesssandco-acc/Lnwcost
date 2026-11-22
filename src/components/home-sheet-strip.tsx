"use client";

import { useState } from "react";
import { useApp } from "@/components/app-state";
import { UiIcons } from "@/components/icons";
import { Button, Card, Field, IconActionLink, TextInput } from "@/components/ui";

export function HomeSheetStrip({ bare = false }: { bare?: boolean }) {
  const Shell = bare ? "div" : Card;
  const shellClass = bare ? "space-y-2" : "space-y-2";
  const app = useApp();
  const [sheetInput, setSheetInput] = useState("");
  const [message, setMessage] = useState("");

  if (!app.signedIn) {
    return (
      <Shell className={shellClass}>
        <h2 className="font-normal">บัญชีและชีต</h2>
        <p className="text-xs text-muted">ล็อกอินก่อนซิงก์</p>
        <div className="max-w-[9.5rem]">
          <IconActionLink href="/api/auth/google" icon={UiIcons.signIn} label="เข้าสู่ระบบ" emphasis />
        </div>
      </Shell>
    );
  }

  if (app.spreadsheetId) {
    return (
      <Shell className={bare ? "space-y-1" : "space-y-1"}>
        <h2 className="font-normal">ชีตหลักพร้อมใช้</h2>
        <p className="text-sm text-muted">ซิงก์ในขั้นที่ 2 จะเขียนลงชีตนี้โดยอัตโนมัติ</p>
      </Shell>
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
    <Shell className={bare ? "space-y-3" : "space-y-3"}>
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
    </Shell>
  );
}