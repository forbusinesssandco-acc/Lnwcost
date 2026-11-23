"use client";

import { useEffect, useId, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useApp } from "@/components/app-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { SheetCreateDialog } from "@/components/sheet-create-dialog";
import { SiteLegalFooter } from "@/components/site-legal-footer";
import { suggestedSheetTitle } from "@/lib/sheet-title";
import { REQUIRED_TABS } from "@/constants/sheets";
import { forgetSheet, readLinkedSheets, rememberSheet, writeLinkedSheets, type LinkedSheet } from "@/lib/linked-sheets";
import {
  BentoTile,
  Button,
  Field,
  GlassHintIconButton,
  IconActionButton,
  PageHeader,
  TextInput,
  focusRing,
} from "@/components/ui";

function sheetListKey(accountId: string) {
  return `lnwcost:sheets:${accountId}`;
}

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
  const [sheetListOpen, setSheetListOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<LinkedSheet | null>(null);
  const [removing, setRemoving] = useState(false);
  const sheetListTitleId = useId();
  const [linkedSheets, setLinkedSheets] = useState<LinkedSheet[]>([]);
  const activeSheet = linkedSheets.find((row) => row.id === app.spreadsheetId) ?? null;

  useEffect(() => {
    if (!app.signedIn) {
      setLinkedSheets([]);
      return;
    }
    const load = () => setLinkedSheets(readLinkedSheets(app.accountId));
    load();
    const onChange = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (!detail || detail === app.accountId) load();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === sheetListKey(app.accountId)) load();
    };
    window.addEventListener("lnwcost:sheets", onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("lnwcost:sheets", onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, [app.signedIn, app.accountId, app.spreadsheetId]);

  useEffect(() => {
    if (!app.signedIn || !app.spreadsheetId) return;
    void fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(app.spreadsheetId)}&view=owner`)
      .then((response) => response.json())
      .then((data: { ownerEmail?: string; title?: string; error?: string }) => {
        if (data.error) setMessage(data.error);
        setOwner(data.ownerEmail ?? "");
        const title = data.title?.trim();
        if (title && app.spreadsheetId) {
          setLinkedSheets(rememberSheet(app.accountId, { id: app.spreadsheetId, title }));
        }
      });
  }, [app.signedIn, app.accountId, app.spreadsheetId]);

  useEffect(() => {
    if (!app.signedIn) return;
    const pending = linkedSheets.filter((row) => !row.title.trim() || row.title === row.id);
    if (pending.length === 0) return;
    let cancelled = false;
    void Promise.all(
      pending.map(async (row) => {
        const response = await fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(row.id)}&view=owner`);
        const data = (await response.json()) as { title?: string };
        return { id: row.id, title: data.title?.trim() ?? "" };
      }),
    ).then((rows) => {
      if (cancelled) return;
      let next = readLinkedSheets(app.accountId);
      for (const row of rows) {
        if (!row.title || row.title === row.id) continue;
        const kept = next.filter((item) => item.id !== row.id);
        next = [{ id: row.id, title: row.title }, ...kept];
      }
      writeLinkedSheets(app.accountId, next);
      setLinkedSheets(next);
    });
    return () => {
      cancelled = true;
    };
  }, [app.signedIn, app.accountId, linkedSheets]);

  function openCreateSheet() {
    setCreateName(suggestedSheetTitle(linkedSheets.map((sheet) => sheet.title)));
    setCreateOpen(true);
  }

  async function createSheet() {
    const title = createName.trim();
    if (!title || creating) return;
    setCreating(true);
    try {
      const response = await fetch("/api/sheets/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, titles: linkedSheets.map((sheet) => sheet.title) }),
      });
      const data = (await response.json()) as { error?: string; spreadsheetId?: string; title?: string };
      if (!response.ok || !data.spreadsheetId) {
        setMessage(data.error ?? "สร้างชีตไม่สำเร็จ");
        return;
      }
      app.setSpreadsheetId(data.spreadsheetId);
      setLinkedSheets(rememberSheet(app.accountId, { id: data.spreadsheetId, title: data.title?.trim() || title }));
      setMessage(`สร้างชีต ${data.title ?? title} แล้ว ใส่หัวคอลัมน์ครบ ${REQUIRED_TABS.length} แท็บ`);
      setCreateOpen(false);
    } finally {
      setCreating(false);
    }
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
      title?: string;
      createdTabs?: string[];
      addedHeaders?: number;
      ownerEmail?: string;
    };
    if (!response.ok || !data.spreadsheetId) {
      setMessage(data.error ?? "เชื่อมชีตไม่สำเร็จ");
      return;
    }
    app.setSpreadsheetId(data.spreadsheetId);
    setLinkedSheets(rememberSheet(app.accountId, { id: data.spreadsheetId, title: data.title?.trim() || "ชีต" }));
    setOwner(data.ownerEmail ?? "");
    const added = (data.createdTabs?.length ?? 0) + (data.addedHeaders ?? 0);
    setMessage(added > 0 ? "เติมแท็บหรือคอลัมน์ที่ขาดแล้ว ไม่ลบข้อมูลเดิม" : "ชีตนี้พร้อมใช้");
    setSheetConnectOpen(false);
  }

  async function renameSheet(sheet: LinkedSheet) {
    const title = editingName.trim();
    if (!title || renaming) return;
    setRenaming(true);
    try {
      const response = await fetch("/api/sheets/rename", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spreadsheetId: sheet.id, title }),
      });
      const data = (await response.json()) as { error?: string; title?: string };
      if (!response.ok) {
        setMessage(data.error ?? "เปลี่ยนชื่อไม่สำเร็จ");
        return;
      }
      setLinkedSheets(rememberSheet(app.accountId, { id: sheet.id, title: data.title?.trim() || title }));
      setEditingId(null);
    } finally {
      setRenaming(false);
    }
  }

  async function removeSheet(sheet: LinkedSheet) {
    if (removing) return;
    setRemoving(true);
    try {
      const response = await fetch(`/api/sheets/file?spreadsheetId=${encodeURIComponent(sheet.id)}`, { method: "DELETE" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setMessage(data.error ?? "ลบชีตไม่สำเร็จ");
        return;
      }
      const next = forgetSheet(app.accountId, sheet.id);
      setLinkedSheets(next);
      if (app.spreadsheetId === sheet.id) {
        app.setSpreadsheetId(next[0]?.id ?? "");
        setOwner("");
      }
      setRemoveTarget(null);
    } finally {
      setRemoving(false);
    }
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
    <>
      <div className="bento-home bento-settings">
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
            {activeSheet && activeSheet.title !== activeSheet.id ? (
              <span className="min-w-0 max-w-full truncate text-xs text-muted">{activeSheet.title}</span>
            ) : null}
            {owner ? (
              <span className="min-w-0 max-w-full truncate text-xs text-muted">
                เจ้าของ <span className="num">{owner}</span>
              </span>
            ) : null}
          </div>
        </div>
        <div className={`grid gap-2 ${app.spreadsheetId ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
          <IconActionButton
            emphasis
            disabled={!app.signedIn}
            icon={UiIcons.plus}
            label="สร้างชีต"
            aria-haspopup="dialog"
            aria-expanded={createOpen}
            onClick={openCreateSheet}
          />
          <IconActionButton
            disabled={!app.signedIn}
            icon={UiIcons.fileSheet}
            label="เชื่อมชีต"
            aria-haspopup="dialog"
            aria-expanded={sheetConnectOpen}
            onClick={() => setSheetConnectOpen(true)}
          />
          <IconActionButton
            disabled={!app.signedIn}
            icon={UiIcons.sheetList}
            label="รายการชีต"
            aria-haspopup="dialog"
            aria-expanded={sheetListOpen}
            onClick={() => setSheetListOpen(true)}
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
      </div>

      <SheetCreateDialog
        open={createOpen}
        name={createName}
        pending={creating}
        onName={setCreateName}
        onDismiss={() => {
          if (!creating) setCreateOpen(false);
        }}
        onConfirm={() => void createSheet()}
      />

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

      <DismissibleOverlay
        open={sheetListOpen}
        onDismiss={() => setSheetListOpen(false)}
        contentClassName="mx-auto w-full max-w-[min(24rem,calc(100%-0.5rem))]"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={sheetListTitleId}
          className="glass-card space-y-3 rounded-3xl p-4 sm:p-5"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex shrink-0 text-ink" aria-hidden>
              <LucideGlyph icon={UiIcons.sheetList} size={22} />
            </span>
            <h2 id={sheetListTitleId} className="font-normal">
              รายการชีต
            </h2>
          </div>
          {linkedSheets.length === 0 ? (
            <p className="text-sm text-muted">ยังไม่มีชีตที่เชื่อมกับบัญชีนี้</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {linkedSheets.map((sheet) => {
                const editing = editingId === sheet.id;
                const label = sheet.title && sheet.title !== sheet.id ? sheet.title : "กำลังอ่านชื่อชีต";
                return (
                  <li key={sheet.id} className="flex min-w-0 items-center gap-1">
                    {editing ? (
                      <input
                        className="min-h-11 min-w-0 flex-1 rounded-2xl border border-[var(--line)] bg-white px-3 text-sm"
                        value={editingName}
                        autoFocus
                        disabled={renaming}
                        onChange={(event) => setEditingName(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") void renameSheet(sheet);
                          if (event.key === "Escape") setEditingId(null);
                        }}
                        onBlur={() => {
                          if (editingName.trim() && editingName.trim() !== sheet.title) void renameSheet(sheet);
                          else setEditingId(null);
                        }}
                      />
                    ) : (
                      <p className="min-w-0 flex-1 truncate px-3 text-sm">{label}</p>
                    )}
                    <GlassHintIconButton
                      hint="แก้ชื่อ"
                      ariaLabel={`แก้ชื่อ ${label}`}
                      onClick={() => {
                        setEditingId(sheet.id);
                        setEditingName(sheet.title === sheet.id ? "" : sheet.title);
                      }}
                    >
                      <LucideGlyph icon={Pencil} size={16} />
                    </GlassHintIconButton>
                    <GlassHintIconButton
                      hint="ลบชีต"
                      ariaLabel={`ลบ ${label}`}
                      className="glass-btn-danger"
                      onClick={() => setRemoveTarget(sheet)}
                    >
                      <LucideGlyph icon={Trash2} size={16} className="text-[var(--color-destructive)]" />
                    </GlassHintIconButton>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex justify-end">
            <Button type="button" variant="quiet" className="min-h-11" onClick={() => setSheetListOpen(false)}>
              ปิด
            </Button>
          </div>
        </div>
      </DismissibleOverlay>

      <ConfirmDialog
        open={removeTarget != null}
        onDismiss={() => {
          if (!removing) setRemoveTarget(null);
        }}
        title={`ลบ ${removeTarget && removeTarget.title.trim() && removeTarget.title !== removeTarget.id ? removeTarget.title.trim() : "ชีตนี้"}?`}
        description="ย้ายชีตนี้ไปถังขยะของ Google Drive"
        confirmLabel="ลบ"
        pending={removing}
        onConfirm={() => {
          if (removeTarget) void removeSheet(removeTarget);
        }}
      />

      <SiteLegalFooter />
    </>
  );
}
