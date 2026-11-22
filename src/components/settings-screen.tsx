"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app-state";
import { ConsentSwitches } from "@/components/consent-switches";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { Button, Card, Field, GlassTextLink, PageHeader, TextInput, focusRing } from "@/components/ui";

interface QuoteRow {
  docId: string;
  supplierName: string;
  docDate: string;
  createdBy: string;
}

export function SettingsScreen() {
  const app = useApp();
  const [sheetInput, setSheetInput] = useState("");
  const [message, setMessage] = useState(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("error") === "oauth"
      ? "เข้าสู่ระบบไม่สำเร็จ ตรวจค่า Google OAuth และ SESSION_SECRET บนเซิร์ฟเวอร์"
      : "",
  );
  const [owner, setOwner] = useState("");
  const [quotes, setQuotes] = useState<QuoteRow[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!app.signedIn || !app.spreadsheetId) return;
    void fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(app.spreadsheetId)}`)
      .then((response) => response.json())
      .then((data: { ownerEmail?: string; quotes?: QuoteRow[]; error?: string }) => {
        if (data.error) setMessage(data.error);
        setOwner(data.ownerEmail ?? "");
        setQuotes(data.quotes ?? []);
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
    setMessage(`สร้างชีต ${data.title ?? ""} แล้ว และใส่หัวคอลัมน์ครบสี่แท็บ`);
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
    setMessage(added > 0 ? "ตรวจหัวตารางแล้ว และเพิ่มเฉพาะแท็บหรือคอลัมน์ที่ขาด โดยไม่ลบข้อมูลเดิม" : "ชีตนี้พร้อมใช้");
  }

  async function removeDocs() {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    const response = await fetch("/api/sheets/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spreadsheetId: app.spreadsheetId, docIds: selected }),
    });
    const data = (await response.json()) as { error?: string; removed?: number };
    setConfirmDelete(false);
    setMessage(response.ok ? `ลบเอกสารที่คุณบันทึกแล้ว ${data.removed ?? 0} รายการ` : data.error ?? "ลบไม่สำเร็จ");
    if (response.ok) setQuotes((current) => current.filter((quote) => !selected.includes(quote.docId)));
    setSelected([]);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    await app.refreshSession();
    setMessage("ออกจากระบบแล้ว เพิกถอนสิทธิ์แอปได้ที่บัญชี Google");
  }

  const mine = quotes.filter((quote) => quote.createdBy && quote.createdBy === app.accountId);

  return (
    <div className="page-enter space-y-4">
      <PageHeader title="ตั้งค่า" lead="บัญชี Google ชีตหลัก และความยินยอม AI" />
      <Card className="space-y-3">
        <h2 className="font-normal">บัญชี Google</h2>
        {app.signedIn ? (
          <>
            <p>{app.name || app.email}</p>
            <p className="text-sm text-muted">หนึ่งธุรกิจใช้หนึ่งชีตหลัก ทีมเข้าถึงผ่านการแชร์ของ Google</p>
            <Button variant="quiet" onClick={() => void logout()}>ออกจากระบบ</Button>
          </>
        ) : (
          <a
            href="/api/auth/google"
            className={`glass-btn glass-btn-emphasis spring flex min-h-12 items-center justify-center gap-2 rounded-[1.25rem] px-4 touch-manipulation ${focusRing}`}
          >
            <LucideGlyph icon={UiIcons.login} size={20} />
            เข้าสู่ระบบด้วย Google
          </a>
        )}
        {!app.configured ? <p className="text-sm text-amber">เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า Google OAuth</p> : null}
      </Card>
      <Card className="space-y-3">
        <h2 className="font-normal">ชีตหลัก</h2>
        <p className="text-sm text-muted">เจ้าของไฟล์บน Google Drive คือเจ้าของข้อมูลของธุรกิจ</p>
        {owner ? <p className="text-sm">เจ้าของไฟล์ {owner}</p> : null}
        <Button disabled={!app.signedIn} onClick={() => void createSheet()}>สร้างชีตใหม่จากแม่แบบ</Button>
        <Field label="ลิงก์หรือรหัสชีตที่มีอยู่">
          <TextInput value={sheetInput} onChange={(event) => setSheetInput(event.target.value)} placeholder="วางลิงก์ Google Sheet" />
        </Field>
        <Button variant="quiet" disabled={!app.signedIn} onClick={() => void connectSheet()}>เชื่อมชีตนี้</Button>
        {app.spreadsheetId ? (
          <GlassTextLink href={`/api/sheets/export?spreadsheetId=${encodeURIComponent(app.spreadsheetId)}`}>ส่งออก Excel (PDPA: พกพาข้อมูลของคุณ)</GlassTextLink>
        ) : null}
      </Card>
      <div>
        <h2 className="mb-3 font-normal">ความยินยอม AI</h2>
        <ConsentSwitches consent={app.consent} onChange={app.setConsent} />
      </div>
      <Card className="space-y-3">
        <h2 className="font-normal">เอกสารที่คุณบันทึก</h2>
        {mine.length === 0 ? <p className="text-sm text-muted">ยังไม่มีแถวที่บัญชีนี้เป็นผู้บันทึก</p> : null}
        {mine.map((quote) => (
          <label key={quote.docId} className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              checked={selected.includes(quote.docId)}
              onChange={(event) =>
                setSelected((current) =>
                  event.target.checked ? [...current, quote.docId] : current.filter((id) => id !== quote.docId),
                )
              }
            />
            <span>{quote.supplierName || quote.docId} <span className="num text-muted">{quote.docDate}</span></span>
          </label>
        ))}
        {selected.length > 0 ? (
          <Button variant="danger" onClick={() => void removeDocs()}>
            {confirmDelete ? "ยืนยันลบออกจากชีต" : "ลบที่เลือกออกจากชีต"}
          </Button>
        ) : null}
      </Card>
      {message ? <p className="glass-chip rounded-2xl p-4 text-sm">{message}</p> : null}
      <p className="text-sm text-muted">ช่วงทดสอบใช้ได้ทุกฟีเจอร์โดยไม่มีค่าใช้จ่าย</p>
      <div className="flex flex-col gap-3">
        <GlassTextLink href="/privacy">นโยบายความเป็นส่วนตัว</GlassTextLink>
        <GlassTextLink href="/terms">ข้อกำหนดการใช้งาน</GlassTextLink>
      </div>
    </div>
  );
}
