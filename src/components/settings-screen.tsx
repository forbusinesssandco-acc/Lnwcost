"use client";

import { useEffect, useId, useState } from "react";
import { Pencil, Plus, Share2, Trash2 } from "lucide-react";
import { useApp } from "@/components/app-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { ColumnImportDialog } from "@/components/column-import-dialog";
import { SheetCreateDialog } from "@/components/sheet-create-dialog";
import { CompanySettings } from "@/components/company-settings";
import { SiteLegalFooter } from "@/components/site-legal-footer";
import { PageFeedback } from "@/components/page-feedback";
import { SyncTargetSummary } from "@/components/sync-target-summary";
import { inferNoticeKind } from "@/lib/notice-kind";
import { suggestedSheetTitle } from "@/lib/sheet-title";
import { REQUIRED_TABS } from "@/constants/sheets";
import { forgetSheet, readLinkedSheets, rememberSheet, writeLinkedSheets, type LinkedSheet } from "@/lib/linked-sheets";
import {
  dropLinkedSheetSchemaCache,
  fetchLinkedSheetSchemaIds,
  splitLinkedSheetSchema,
} from "@/lib/sheets/schema-client";
import {
  BentoTile,
  Button,
  GlassHintIconButton,
  IconActionButton,
  PageHeader,
  SectionHead,
  StatusChip,
  focusRing,
} from "@/components/ui";

function sheetListKey(accountId: string) {
  return `lnwcost:sheets:${accountId}`;
}

const folderCache = new Map<string, { id: string; name: string; url: string }[]>();

export function SettingsScreen() {
  const app = useApp();
  const [sheetConnectOpen, setSheetConnectOpen] = useState(false);
  const [message, setMessage] = useState(() => {
    if (typeof window === "undefined") return "";
    const error = new URLSearchParams(window.location.search).get("error");
    if (error === "banned") return "บัญชีนี้ถูกระงับ";
    if (error === "oauth") return "เข้าสู่ระบบไม่สำเร็จ ตรวจ Google OAuth และ SESSION_SECRET บนเซิร์ฟเวอร์";
    return "";
  });
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [sheetListOpen, setSheetListOpen] = useState(false);
  const [schemaIds, setSchemaIds] = useState<string[] | null>(null);
  const [schemaChecking, setSchemaChecking] = useState(false);
  const [folderListOpen, setFolderListOpen] = useState(false);
  const [folders, setFolders] = useState<{ id: string; name: string; url: string }[]>(
    () => folderCache.get(app.accountId) ?? [],
  );
  const [folderNote, setFolderNote] = useState("");
  const [folderEditingId, setFolderEditingId] = useState<string | null>(null);
  const [folderEditingName, setFolderEditingName] = useState("");
  const [folderRenaming, setFolderRenaming] = useState(false);
  const [folderRemove, setFolderRemove] = useState<{ id: string; name: string } | null>(null);
  const [folderRemoving, setFolderRemoving] = useState(false);
  const folderListTitleId = useId();
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<LinkedSheet | null>(null);
  const [removing, setRemoving] = useState(false);
  const sheetListTitleId = useId();
  const mainSheetPickTitleId = useId();
  const [mainSheetPickOpen, setMainSheetPickOpen] = useState(false);
  const [linkedSheets, setLinkedSheets] = useState<LinkedSheet[]>([]);
  const activeSheet = linkedSheets.find((row) => row.id === app.spreadsheetId) ?? null;
  const usableSheets =
    schemaIds === null ? null : linkedSheets.filter((sheet) => schemaIds.includes(sheet.id));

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
    if (!sheetListOpen || linkedSheets.length === 0) {
      setSchemaIds(linkedSheets.length === 0 ? [] : null);
      return;
    }
    const sheetIds = linkedSheets.map((sheet) => sheet.id);
    const cached = splitLinkedSheetSchema(app.accountId, sheetIds);
    setSchemaIds(cached.matches);
    setSchemaChecking(cached.pending.length > 0);
    if (cached.pending.length === 0) return;
    let cancelled = false;
    void fetchLinkedSheetSchemaIds(app.accountId, sheetIds, (ids) => {
      if (!cancelled) setSchemaIds(ids);
    })
      .catch(() => {
        if (!cancelled) setSchemaIds(cached.matches);
      })
      .finally(() => {
        if (!cancelled) setSchemaChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sheetListOpen, linkedSheets, app.accountId]);

  useEffect(() => {
    if (!app.signedIn || !app.spreadsheetId) return;
    void fetch(`/api/sheets/history?spreadsheetId=${encodeURIComponent(app.spreadsheetId)}&view=owner`)
      .then((response) => response.json())
      .then((data: { ownerEmail?: string; title?: string; error?: string }) => {
        if (data.error) setMessage(data.error);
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

  async function refreshSheetsFromDrive() {
    if (!app.signedIn) return;
    const response = await fetch("/api/sheets/files");
    const data = (await response.json().catch(() => ({}))) as {
      files?: { id: string; title: string }[];
      trashedIds?: string[];
    };
    if (!response.ok || !data.files) return;
    const gone = new Set(data.trashedIds ?? []);
    let next = readLinkedSheets(app.accountId).filter((row) => !gone.has(row.id));
    for (const file of data.files) {
      const title = file.title.trim() || "ชีต";
      const index = next.findIndex((row) => row.id === file.id);
      if (index >= 0) next[index] = { id: file.id, title };
      else next = [...next, { id: file.id, title }];
    }
    const previous = readLinkedSheets(app.accountId);
    const changed =
      previous.length !== next.length ||
      next.some((row, index) => row.id !== previous[index]?.id || row.title !== previous[index]?.title);
    if (!changed) return;
    writeLinkedSheets(app.accountId, next);
    setLinkedSheets(next);
  }

  useEffect(() => {
    if (!app.signedIn) return;
    void refreshSheetsFromDrive();
    const timer = window.setInterval(() => void refreshSheetsFromDrive(), 2000);
    return () => window.clearInterval(timer);
  }, [app.signedIn, app.accountId]);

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
      dropLinkedSheetSchemaCache(app.accountId);
      setMessage(`สร้างชีต ${data.title ?? title} แล้ว ใส่หัวคอลัมน์ครบ ${REQUIRED_TABS.length} แท็บ`);
      setCreateOpen(false);
    } finally {
      setCreating(false);
    }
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
      dropLinkedSheetSchemaCache(app.accountId);
      if (app.spreadsheetId === sheet.id) {
        app.setSpreadsheetId(next[0]?.id ?? "");
      }
      setRemoveTarget(null);
    } finally {
      setRemoving(false);
    }
  }

  async function loadFolders() {
    const cached = folderCache.get(app.accountId);
    if (cached) setFolders(cached);
    try {
      const response = await fetch("/api/drive/folder");
      const data = (await response.json()) as {
        error?: string;
        folders?: { id: string; name: string; url: string }[];
      };
      if (!response.ok) {
        if (!cached?.length) setFolders([]);
        setFolderNote(data.error ?? "อ่านโฟลเดอร์ใน Drive ไม่ได้");
        return;
      }
      const rows = data.folders ?? [];
      folderCache.set(app.accountId, rows);
      setFolders(rows);
      setFolderNote((note) =>
        rows.length === 0
          ? "ยังไม่มีโฟลเดอร์ บันทึกไฟล์ครั้งแรกแล้วจะสร้างให้"
          : note === "กำลังอ่านโฟลเดอร์" || note.startsWith("ยังไม่มี")
            ? ""
            : note,
      );
    } catch {
      if (!cached?.length) setFolders([]);
      setFolderNote("อ่านโฟลเดอร์ใน Drive ไม่ได้");
    }
  }

  useEffect(() => {
    if (!app.signedIn) return;
    void loadFolders();
    const timer = window.setInterval(() => void loadFolders(), 2000);
    return () => window.clearInterval(timer);
  }, [app.signedIn, app.accountId]);

  async function renameFolder(folder: { id: string; name: string }) {
    const name = folderEditingName.trim();
    if (!name || folderRenaming) return;
    setFolderRenaming(true);
    try {
      const response = await fetch("/api/drive/folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId: folder.id, name }),
      });
      const data = (await response.json()) as { error?: string; name?: string };
      if (!response.ok) {
        setFolderNote(data.error ?? "เปลี่ยนชื่อโฟลเดอร์ไม่สำเร็จ");
        return;
      }
      const nextName = data.name?.trim() || name;
      setFolders((current) => {
        const next = current.map((item) => (item.id === folder.id ? { ...item, name: nextName } : item));
        folderCache.set(app.accountId, next);
        return next;
      });
      setFolderEditingId(null);
    } finally {
      setFolderRenaming(false);
    }
  }

  async function removeFolder(folder: { id: string; name: string }) {
    if (folderRemoving) return;
    setFolderRemoving(true);
    try {
      const response = await fetch(`/api/drive/folder?folderId=${encodeURIComponent(folder.id)}`, { method: "DELETE" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setFolderNote(data.error ?? "ลบโฟลเดอร์ไม่สำเร็จ");
        return;
      }
      setFolders((current) => {
        const next = current.filter((item) => item.id !== folder.id);
        folderCache.set(app.accountId, next);
        return next;
      });
      setFolderRemove(null);
    } finally {
      setFolderRemoving(false);
    }
  }

  async function exportExcel(spreadsheetId: string) {
    if (!spreadsheetId || exportingId) return;
    setExportingId(spreadsheetId);
    try {
      const response = await fetch(`/api/sheets/export?spreadsheetId=${encodeURIComponent(spreadsheetId)}`);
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
      setMessage(`ส่งออกไฟล์ ${filename} แล้ว`);
    } catch {
      setMessage("ส่งออกไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setExportingId(null);
    }
  }

  const activeSheetLabel =
    activeSheet && activeSheet.title !== activeSheet.id ? activeSheet.title : "ยังไม่เลือกชีต";

  return (
    <>
      <div className="bento-home bento-settings">
        <BentoTile plain span="bento-span-6">
          <PageHeader title="ตั้งค่า" icon={UiIcons.settings} />
        </BentoTile>

        <BentoTile span="bento-span-6" className="settings-status-strip">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip tone={app.signedIn ? "ok" : "warn"}>
              {app.signedIn ? (
                <>
                  เข้าสู่ระบบแล้ว <span className="num text-muted">{app.email}</span>
                </>
              ) : (
                "ยังไม่ได้เข้าสู่ระบบ — ใช้ปุ่มด้านบนขวา"
              )}
            </StatusChip>
            {!app.configured ? <StatusChip tone="warn">ยังไม่ตั้ง OAuth</StatusChip> : null}
            {app.signedIn ? (
              <StatusChip
                tone={app.spreadsheetId ? "ok" : "neutral"}
                aria-haspopup="dialog"
                aria-expanded={mainSheetPickOpen}
                aria-label={`ชีตหลัก ${activeSheetLabel}`}
                onClick={() => {
                  setMainSheetPickOpen(true);
                  void refreshSheetsFromDrive();
                }}
              >
                ชีตหลัก <span className="max-w-[12rem] truncate">{activeSheetLabel}</span>
              </StatusChip>
            ) : null}
          </div>
        </BentoTile>

        <BentoTile span="bento-span-6" className="home-workspace-panel settings-sheet-panel">
          <SectionHead icon={UiIcons.fileSheet} title="Google Sheet" />
          <div className="home-primary-actions settings-primary-actions">
            <IconActionButton
              emphasis
              disabled={!app.signedIn}
              icon={UiIcons.plus}
              iconClassName="text-emerald"
              label="สร้างชีต"
              className="home-bento-action-btn"
              aria-haspopup="dialog"
              aria-expanded={createOpen}
              onClick={openCreateSheet}
            />
            <IconActionButton
              icon={UiIcons.fileSheet}
              iconClassName="text-olive"
              label="นำเข้าข้อมูล"
              className="home-bento-action-btn"
              aria-haspopup="dialog"
              aria-expanded={sheetConnectOpen}
              onClick={() => setSheetConnectOpen(true)}
            />
          </div>
          <hr className="home-section-rule" />
          <SectionHead icon={UiIcons.driveFolder} title="รายการที่เชื่อมแล้ว" />
          <div className="home-secondary-actions settings-secondary-actions">
            <IconActionButton
              disabled={!app.signedIn}
              icon={UiIcons.sheetList}
              iconClassName="text-emerald"
              label="รายการ Sheet"
              className="home-bento-action-btn"
              aria-haspopup="dialog"
              aria-expanded={sheetListOpen}
              onClick={() => {
                setSheetListOpen(true);
                void refreshSheetsFromDrive();
              }}
            />
            <IconActionButton
              disabled={!app.signedIn}
              icon={UiIcons.driveFolder}
              iconClassName="text-amber"
              label="รายการโฟลเดอร์"
              className="home-bento-action-btn"
              aria-haspopup="dialog"
              aria-expanded={folderListOpen}
              onClick={() => {
                setFolderListOpen(true);
                if (!(folderCache.get(app.accountId)?.length || folders.length)) setFolderNote("กำลังอ่านโฟลเดอร์");
                void loadFolders();
              }}
            />
          </div>
        </BentoTile>

        <CompanySettings bare />

        {message && inferNoticeKind(message) !== "success" ? (
          <BentoTile plain span="bento-span-6">
            <PageFeedback message={message} onDismiss={() => setMessage("")} />
          </BentoTile>
        ) : null}

        <BentoTile span="bento-span-6" className="settings-legal-panel min-w-0">
          <SiteLegalFooter placement="inline" />
        </BentoTile>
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
        open={folderListOpen}
        onDismiss={() => setFolderListOpen(false)}
        contentClassName="mx-auto w-full max-w-[min(24rem,calc(100%-0.5rem))]"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={folderListTitleId}
          className="glass-card space-y-3 rounded-3xl p-4 sm:p-5"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex shrink-0 text-ink" aria-hidden>
              <LucideGlyph icon={UiIcons.driveFolder} size={22} />
            </span>
            <h2 id={folderListTitleId} className="font-normal">
              รายการโฟลเดอร์
            </h2>
          </div>
          {folders.length === 0 ? (
            <p className="text-sm text-muted">{folderNote}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {folders.map((item) => {
                const editing = folderEditingId === item.id;
                return (
                  <li key={item.id} className="flex min-w-0 items-center gap-1">
                    {editing ? (
                      <input
                        className="min-h-11 min-w-0 flex-1 rounded-2xl border border-[var(--line)] bg-white px-3 text-sm"
                        value={folderEditingName}
                        autoFocus
                        disabled={folderRenaming}
                        onChange={(event) => setFolderEditingName(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") void renameFolder(item);
                          if (event.key === "Escape") setFolderEditingId(null);
                        }}
                        onBlur={() => {
                          if (folderEditingName.trim() && folderEditingName.trim() !== item.name) void renameFolder(item);
                          else setFolderEditingId(null);
                        }}
                      />
                    ) : (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className={`min-w-0 flex-1 truncate px-3 text-sm text-ink underline-offset-2 hover:underline ${focusRing}`}
                      >
                        {item.name}
                      </a>
                    )}
                    <GlassHintIconButton
                      hint="แก้ชื่อ"
                      ariaLabel={`แก้ชื่อ ${item.name}`}
                      onClick={() => {
                        setFolderEditingId(item.id);
                        setFolderEditingName(item.name);
                      }}
                    >
                      <LucideGlyph icon={Pencil} size={16} />
                    </GlassHintIconButton>
                    <GlassHintIconButton
                      hint="แชร์โฟลเดอร์"
                      ariaLabel={`แชร์ ${item.name}`}
                      onClick={() => {
                        void navigator.clipboard?.writeText(item.url);
                        setFolderNote("คัดลอกลิงก์โฟลเดอร์แล้ว");
                      }}
                    >
                      <LucideGlyph icon={Share2} size={16} />
                    </GlassHintIconButton>
                    <GlassHintIconButton
                      hint="ลบโฟลเดอร์"
                      ariaLabel={`ลบ ${item.name}`}
                      className="glass-btn-danger"
                      onClick={() => setFolderRemove(item)}
                    >
                      <LucideGlyph icon={Trash2} size={16} className="text-[var(--color-destructive)]" />
                    </GlassHintIconButton>
                  </li>
                );
              })}
            </ul>
          )}
          {folderNote && folders.length > 0 ? <p className="text-sm text-muted">{folderNote}</p> : null}
          <div className="flex justify-end">
            <Button type="button" variant="quiet" className="min-h-11" onClick={() => setFolderListOpen(false)}>
              ปิด
            </Button>
          </div>
        </div>
      </DismissibleOverlay>

      <ColumnImportDialog
        open={sheetConnectOpen}
        onDismiss={() => setSheetConnectOpen(false)}
        consent={app.consent}
        linkedSheets={linkedSheets}
        activeSpreadsheetId={app.spreadsheetId}
        onImported={(result) => {
          app.setSpreadsheetId(result.spreadsheetId);
          setLinkedSheets(rememberSheet(app.accountId, { id: result.spreadsheetId, title: result.title }));
          dropLinkedSheetSchemaCache(app.accountId);
          setMessage(`นำเข้าแล้ว บันทึก ${result.written} ข้ามซ้ำ ${result.skipped}`);
          setSheetConnectOpen(false);
        }}
      />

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
              รายการ Sheet
            </h2>
          </div>
          <p className="text-sm text-muted">
            แสดงเฉพาะชีตที่แท็บและหัวคอลัมน์ตรงกับแอป ชีตที่สร้างเองแล้วยังไม่มีโครงนี้จะไม่แสดง
          </p>
          {schemaChecking && (usableSheets?.length ?? 0) === 0 ? (
            <p className="text-sm text-muted">กำลังตรวจโครงชีต</p>
          ) : usableSheets !== null && usableSheets.length === 0 ? (
            <p className="text-sm text-muted">ยังไม่มีชีตที่ใช้งานกับแอปได้</p>
          ) : usableSheets !== null ? (
            <ul className="flex flex-col gap-3">
              {usableSheets.map((sheet) => {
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
                      hint={exportingId === sheet.id ? "กำลังส่งออก" : "ส่งออก Excel"}
                      ariaLabel={`ส่งออก ${label}`}
                      disabled={exportingId === sheet.id}
                      onClick={() => void exportExcel(sheet.id)}
                    >
                      <LucideGlyph icon={Share2} size={16} />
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
          ) : null}
          {schemaChecking && (usableSheets?.length ?? 0) > 0 ? (
            <p className="text-sm text-muted">กำลังตรวจชีตที่เหลือ</p>
          ) : null}
          <div className="flex justify-end">
            <Button type="button" variant="quiet" className="min-h-11" onClick={() => setSheetListOpen(false)}>
              ปิด
            </Button>
          </div>
        </div>
      </DismissibleOverlay>

      <DismissibleOverlay
        open={mainSheetPickOpen}
        onDismiss={() => setMainSheetPickOpen(false)}
        contentClassName="mx-auto w-full max-w-[min(24rem,calc(100%-0.5rem))]"
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={mainSheetPickTitleId}
          className="glass-card space-y-3 rounded-3xl p-4 sm:p-5"
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex shrink-0 text-ink" aria-hidden>
              <LucideGlyph icon={UiIcons.fileSheet} size={22} />
            </span>
            <h2 id={mainSheetPickTitleId} className="min-w-0 flex-1 font-normal">
              เลือกชีตหลัก
            </h2>
            <GlassHintIconButton
              hint="สร้างชีต"
              ariaLabel="สร้างชีตใหม่"
              onClick={() => {
                setMainSheetPickOpen(false);
                openCreateSheet();
              }}
            >
              <LucideGlyph icon={Plus} size={16} />
            </GlassHintIconButton>
          </div>
          {linkedSheets.length === 0 ? (
            <p className="text-sm text-muted">ยังไม่มีชีตที่เชื่อมกับบัญชีนี้</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {linkedSheets.map((sheet) => {
                const current = sheet.id === app.spreadsheetId;
                const label = sheet.title && sheet.title !== sheet.id ? sheet.title : "กำลังอ่านชื่อชีต";
                return (
                  <li key={sheet.id}>
                    <button
                      type="button"
                      className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border px-3 text-start text-sm touch-manipulation ${focusRing} ${current ? "border-[rgba(0,88,168,0.32)] bg-[var(--pastel-mint)] text-ink" : "border-[var(--line)] bg-white"}`}
                      aria-pressed={current}
                      onClick={() => {
                        app.setSpreadsheetId(sheet.id);
                        setMainSheetPickOpen(false);
                      }}
                    >
                      <span className="truncate">{label}</span>
                      {current ? <span className="shrink-0 text-xs text-muted">ใช้อยู่</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {linkedSheets.length === 0 ? (
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="primary"
                className="min-h-11"
                onClick={() => {
                  setMainSheetPickOpen(false);
                  openCreateSheet();
                }}
              >
                สร้างชีต
              </Button>
              <Button
                type="button"
                variant="quiet"
                className="min-h-11"
                onClick={() => {
                  setMainSheetPickOpen(false);
                  setSheetConnectOpen(true);
                }}
              >
                นำเข้าข้อมูล
              </Button>
            </div>
          ) : null}
          <div className="flex justify-end">
            <Button type="button" variant="quiet" className="min-h-11" onClick={() => setMainSheetPickOpen(false)}>
              ปิด
            </Button>
          </div>
        </div>
      </DismissibleOverlay>

      <ConfirmDialog
        open={folderRemove != null}
        onDismiss={() => {
          if (!folderRemoving) setFolderRemove(null);
        }}
        title="ลบโฟลเดอร์นี้?"
        description={
          <SyncTargetSummary
            showSheet={false}
            folderName={folderRemove?.name.trim() || "โฟลเดอร์นี้"}
          >
            <p className="text-sm text-muted">ย้ายโฟลเดอร์ไปถังขยะของ Google Drive</p>
          </SyncTargetSummary>
        }
        descriptionClassName="w-full max-w-none"
        wide
        confirmLabel="ลบ"
        pending={folderRemoving}
        onConfirm={() => {
          if (folderRemove) void removeFolder(folderRemove);
        }}
      />

      {message && inferNoticeKind(message) === "success" ? (
        <PageFeedback message={message} onDismiss={() => setMessage("")} />
      ) : null}

      <ConfirmDialog
        open={removeTarget != null}
        onDismiss={() => {
          if (!removing) setRemoveTarget(null);
        }}
        title="ลบชีตนี้?"
        description={
          <SyncTargetSummary
            showFolder={false}
            sheetName={
              removeTarget && removeTarget.title.trim() && removeTarget.title !== removeTarget.id
                ? removeTarget.title.trim()
                : removeTarget?.id || "ชีตนี้"
            }
          >
            <p className="text-sm text-muted">ย้ายชีตไปถังขยะของ Google Drive</p>
          </SyncTargetSummary>
        }
        descriptionClassName="w-full max-w-none"
        wide
        confirmLabel="ลบ"
        pending={removing}
        onConfirm={() => {
          if (removeTarget) void removeSheet(removeTarget);
        }}
      />

    </>
  );
}
