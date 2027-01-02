"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useApp } from "@/components/app-state";
import { useSettingsCompanies } from "@/hooks/use-settings-companies";
import type { CompanyRecord } from "@/lib/companies/store";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { reconcileBodyScrollLock } from "@/components/dismissible-overlay";
import { UiIcons } from "@/components/icons";
import { ColumnImportDialog } from "@/components/column-import-dialog";
import { SettingsFolderListDialog } from "@/components/settings-folder-list-dialog";
import { SettingsSheetListDialog } from "@/components/settings-sheet-list-dialog";
import { SheetCreateDialog } from "@/components/sheet-create-dialog";
import { ConsentSwitches } from "@/components/consent-switches";
import { CompanySettings } from "@/components/company-settings";
import { IssuedDocFormatsPanel } from "@/components/issued-doc-formats-panel";
import { DeveloperSupportPanel } from "@/components/developer-support-panel";
import { SiteLegalFooter } from "@/components/site-legal-footer";
import { PageFeedback } from "@/components/page-feedback";
import { SyncTargetSummary } from "@/components/sync-target-summary";
import { inferNoticeKind } from "@/lib/notice-kind";
import { suggestedSheetTitle } from "@/lib/sheet-title";
import {
  forgetSheet,
  isRetiredBundleLinkedSheet,
  fetchActiveSpreadsheetTitleNames,
  fetchSheetOwner,
  fetchSpreadsheetFiles,
  invalidateSheetFileList,
  readLinkedSheets,
  rememberSheet,
  sheetOwnerCacheKey,
  writeLinkedSheets,
  type LinkedSheet,
} from "@/lib/linked-sheets";
import { invalidateMarkedDriveFolders, listMarkedDriveFolders } from "@/lib/drive/supplier-quote-folder";
import {
  dropLinkedSheetSchemaCache,
  fetchLinkedSheetSchemaIds,
  linkedSheetCanBeMain,
  linkedSheetSchemaMatches,
  splitLinkedSheetSchema,
} from "@/lib/sheets/schema-client";
import { invalidateClientFetch, invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";
import {
  bootstrapCompaniesOnSheet,
  clearWorkbookReconcileSession,
} from "@/lib/sheets/pull-companies";
import {
  BentoTile,
  IconActionButton,
  PageHeader,
} from "@/components/ui";

function sheetListKey(accountId: string) {
  return `lnwcost:sheets:${accountId}`;
}

const folderCache = new Map<string, { id: string; name: string; url: string }[]>();

function patchCompanyRecord(list: CompanyRecord[], record: CompanyRecord): CompanyRecord[] {
  const index = list.findIndex((row) => row.id === record.id);
  if (index < 0) return [...list, record];
  const next = [...list];
  next[index] = record;
  return next;
}

export function SettingsScreen() {
  const app = useApp();
  const [sheetConnectOpen, setSheetConnectOpen] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    queueMicrotask(() => {
      const error = new URLSearchParams(window.location.search).get("error");
      if (error === "banned") setMessage("บัญชีนี้ถูกระงับ");
      else if (error === "oauth")
        setMessage("เข้าสู่ระบบไม่สำเร็จ ตรวจ Google OAuth และ SESSION_SECRET บนเซิร์ฟเวอร์");
    });
  }, []);
  const [sheetListOpen, setSheetListOpen] = useState(false);
  const [sheetListRefreshing, setSheetListRefreshing] = useState(false);
  const [schemaIds, setSchemaIds] = useState<string[] | null>(null);
  const [schemaChecking, setSchemaChecking] = useState(false);
  const [folderListOpen, setFolderListOpen] = useState(false);
  const [folderListRefreshing, setFolderListRefreshing] = useState(false);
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
  const [settingMainId, setSettingMainId] = useState<string | null>(null);
  const [downloadingSheetId, setDownloadingSheetId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<LinkedSheet | null>(null);
  const [removing, setRemoving] = useState(false);
  const sheetListTitleId = useId();
  const [linkedSheets, setLinkedSheets] = useState<LinkedSheet[]>([]);
  const [driveSheetList, setDriveSheetList] = useState<LinkedSheet[]>([]);

  const detachStaleLinkedSheet = useCallback(
    (sheetId: string) => {
      clearWorkbookReconcileSession(sheetId);
      invalidateSpreadsheetClientCache(sheetId);
      const next = forgetSheet(app.accountId, sheetId);
      setLinkedSheets(next);
      dropLinkedSheetSchemaCache(app.accountId);
      if (app.spreadsheetId === sheetId) app.setSpreadsheetId(next[0]?.id ?? "");
      setMessage("ชีตที่เชื่อมไม่พบใน Drive แล้ว ยกเลิกการเชื่อมแล้ว — สร้างหรือเชื่อมชีตใหม่ได้");
    },
    [app],
  );
  const { companies, setCompanies, refreshCompanies } = useSettingsCompanies(app.spreadsheetId, app.signedIn, app.accountId, {
    onSheetNotFound: detachStaleLinkedSheet,
  });
  const onCompanyUpdate = useCallback(
    (record: CompanyRecord) => {
      setCompanies((current) => patchCompanyRecord(current, record));
    },
    [setCompanies],
  );

  useEffect(() => {
    reconcileBodyScrollLock();
  }, []);

  useEffect(() => {
    if (!app.signedIn) {
      queueMicrotask(() => {
        setLinkedSheets([]);
        setDriveSheetList([]);
        setFolders([]);
      });
      return;
    }
    const load = () => setLinkedSheets(readLinkedSheets(app.accountId));
    load();
    void fetchSpreadsheetFiles({ includeTrashed: false }).then((data) => {
      if (!data) return;
      const live = new Map(data.files.map((file) => [file.id, file.title.trim()]));
      let next = readLinkedSheets(app.accountId);
      let changed = false;
      next = next.map((row) => {
        const title = live.get(row.id);
        if (!title || title === row.title) return row;
        changed = true;
        return { id: row.id, title };
      });
      if (changed) {
        writeLinkedSheets(app.accountId, next);
        setLinkedSheets(next);
      }
      const ids = (changed ? next : readLinkedSheets(app.accountId)).map((sheet) => sheet.id);
      if (ids.length > 0) void fetchLinkedSheetSchemaIds(app.accountId, ids);
    });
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

  async function checkDriveSheetSchemas(sheetIds: string[], recheckSchema: boolean, reprobeMisses = false) {
    if (sheetIds.length === 0) {
      setSchemaIds([]);
      return;
    }
    if (recheckSchema) dropLinkedSheetSchemaCache(app.accountId);
    const splitOpts = { reprobeMisses: recheckSchema || reprobeMisses };
    const cached = splitLinkedSheetSchema(app.accountId, sheetIds, Date.now(), splitOpts);
    setSchemaIds(cached.matches);
    const needsSchema = recheckSchema || cached.pending.length > 0;
    if (!needsSchema) return;
    const preferIds = [
      app.spreadsheetId,
      ...linkedSheets.map((sheet) => sheet.id),
    ];
    setSchemaChecking(true);
    try {
      const ids = await fetchLinkedSheetSchemaIds(
        app.accountId,
        sheetIds,
        (matches) => {
          setSchemaIds(matches);
        },
        preferIds,
        splitOpts,
      ).catch(() => linkedSheetSchemaMatches(app.accountId, sheetIds));
      setSchemaIds(ids);
    } finally {
      setSchemaChecking(false);
    }
  }

  async function syncSheetListFromDrive(recheckSchema = false) {
    if (!app.signedIn) return;
    setSheetListRefreshing(true);
    const seedSheets = driveSheetList.length > 0 ? driveSheetList : linkedSheets;
    const seedIds = seedSheets.map((sheet) => sheet.id);
    if (seedIds.length > 0) {
      setSchemaIds(splitLinkedSheetSchema(app.accountId, seedIds).matches);
    }
    try {
      if (recheckSchema) invalidateSheetFileList();
      const data = await fetchSpreadsheetFiles({ includeTrashed: false });
      if (!data) {
        setMessage("อ่านรายการชีตจาก Drive ไม่ได้");
        return;
      }
      const list: LinkedSheet[] = data.files.map((file) => ({
        id: file.id,
        title: file.title.trim() || "ชีต",
      }));
      list.sort((left, right) => left.title.localeCompare(right.title, "th"));
      setDriveSheetList(list);
      void checkDriveSheetSchemas(
        list.map((sheet) => sheet.id),
        recheckSchema,
        !recheckSchema,
      );
    } finally {
      setSheetListRefreshing(false);
    }
  }

  useEffect(() => {
    queueMicrotask(() => setSchemaIds(null));
  }, [app.accountId]);

  useEffect(() => {
    if (!sheetListOpen || !app.signedIn) return;
    queueMicrotask(() => {
      void syncSheetListFromDrive(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per dialog open
  }, [sheetListOpen, app.signedIn, app.accountId]);

  useEffect(() => {
    if (!app.signedIn || !app.spreadsheetId) return;
    const cached = linkedSheets.find((row) => row.id === app.spreadsheetId);
    if (cached?.title?.trim() && cached.title !== cached.id) return;
    const sheetId = app.spreadsheetId;
    void fetchSheetOwner(sheetId)
      .then((data) => {
        if (data.status === 404) {
          detachStaleLinkedSheet(sheetId);
          return;
        }
        if (data.error) setMessage(data.error);
        const title = data.title?.trim();
        if (title) setLinkedSheets(rememberSheet(app.accountId, { id: sheetId, title }));
      })
      .catch(() => undefined);
  }, [app.signedIn, app.accountId, app.spreadsheetId, linkedSheets, detachStaleLinkedSheet]);

  useEffect(() => {
    if (!app.signedIn || !sheetListOpen) return;
    const pending = linkedSheets.filter((row) => !row.title.trim() || row.title === row.id);
    if (pending.length === 0) return;
    let cancelled = false;
    void Promise.all(
      pending.map(async (row) => {
        const data = await fetchSheetOwner(row.id).catch(() => null);
        return { id: row.id, title: data?.status === 200 ? data.title?.trim() ?? "" : "" };
      }),
    ).then((rows) => {
      if (cancelled) return;
      const patchTitle = (list: LinkedSheet[]) => {
        let next = list;
        for (const row of rows) {
          if (!row.title || row.title === row.id) continue;
          const index = next.findIndex((item) => item.id === row.id);
          if (index < 0) continue;
          const copy = [...next];
          copy[index] = { id: row.id, title: row.title };
          next = copy;
        }
        return next;
      };
      setDriveSheetList((current) => patchTitle(current));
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
  }, [app.signedIn, app.accountId, linkedSheets, sheetListOpen]);

  async function refreshSheetsFromDrive() {
    if (!app.signedIn) return;
    const data = await fetchSpreadsheetFiles({ includeTrashed: false });
    if (!data) return;
    const next: LinkedSheet[] = [];
    for (const file of data.files) {
      const title = file.title.trim() || "ชีต";
      if (isRetiredBundleLinkedSheet(title)) continue;
      next.push({ id: file.id, title });
    }
    next.sort((left, right) => left.title.localeCompare(right.title, "th"));
    const previous = readLinkedSheets(app.accountId);
    const changed =
      previous.length !== next.length ||
      next.some((row, index) => row.id !== previous[index]?.id || row.title !== previous[index]?.title);
    writeLinkedSheets(app.accountId, next);
    setLinkedSheets(next);
    if (!changed) return;
    dropLinkedSheetSchemaCache(app.accountId);
  }

  async function openCreateSheet() {
    await refreshSheetsFromDrive();
    const remote = await fetchActiveSpreadsheetTitleNames();
    const taken = remote ?? readLinkedSheets(app.accountId).map((sheet) => sheet.title);
    setCreateName(suggestedSheetTitle(taken));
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
        body: JSON.stringify({ title }),
      });
      const data = (await response.json()) as { error?: string; spreadsheetId?: string; title?: string };
      if (!response.ok || !data.spreadsheetId) {
        setMessage(data.error ?? "สร้างชีตไม่สำเร็จ");
        return;
      }
      const sheetId = data.spreadsheetId;
      const displayTitle = data.title?.trim() || title;
      invalidateSheetFileList();
      invalidateClientFetch(sheetOwnerCacheKey(sheetId));
      setLinkedSheets(rememberSheet(app.accountId, { id: sheetId, title: displayTitle }));
      dropLinkedSheetSchemaCache(app.accountId);
      setCreateOpen(false);
      setMessage(`สร้างชีต ${displayTitle} แล้ว ตั้งเป็นชีตหลักได้ที่รายการชีต`);
      void bootstrapCompaniesOnSheet(sheetId).catch(() => undefined);
    } finally {
      setCreating(false);
    }
  }

  async function downloadSheetXlsx(sheet: LinkedSheet) {
    if (downloadingSheetId) return;
    setDownloadingSheetId(sheet.id);
    setMessage("");
    try {
      const response = await fetch(
        `/api/sheets/export-xlsx?spreadsheetId=${encodeURIComponent(sheet.id)}`,
      );
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setMessage(data.error ?? "ดาวน์โหลดไม่ได้");
        return;
      }
      const blob = await response.blob();
      const fallback =
        sheet.title.trim() && sheet.title !== sheet.id ? `${sheet.title.trim()}.xlsx` : "ชีต.xlsx";
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = fallback;
      link.click();
      URL.revokeObjectURL(link.href);
    } finally {
      setDownloadingSheetId(null);
    }
  }

  async function setMainLinkedSheet(sheet: LinkedSheet) {
    if (app.spreadsheetId === sheet.id || settingMainId) return;
    if (!linkedSheetCanBeMain(app.accountId, sheet.id, schemaIds)) {
      setMessage("ชีตนี้หัวคอลัมน์ไม่ตรงกับแอป ตั้งเป็นชีตหลักไม่ได้");
      return;
    }
    setSettingMainId(sheet.id);
    try {
      const response = await fetch("/api/sheets/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: sheet.id }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok || !data || !("spreadsheetId" in data) || data.spreadsheetId !== sheet.id) {
        setMessage(data?.error || "ตั้งชีตหลักไม่สำเร็จ ลองอีกครั้ง");
        return;
      }
      app.setSpreadsheetId(sheet.id, { alreadyConnected: true });
      setLinkedSheets(rememberSheet(app.accountId, sheet));
      invalidateSpreadsheetClientCache(sheet.id);
      const label = sheet.title.trim() && sheet.title !== sheet.id ? sheet.title : "ชีต";
      setMessage(`ตั้ง ${label} เป็นชีตหลักแล้ว`);
    } catch {
      setMessage("ยืนยันผลการตั้งชีตหลักไม่ได้ กรุณาโหลดหน้าใหม่เพื่อตรวจสอบ");
    } finally {
      setSettingMainId(null);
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
      invalidateSheetFileList();
      invalidateClientFetch(sheetOwnerCacheKey(sheet.id));
      const displayTitle = data.title?.trim() || title;
      setLinkedSheets(rememberSheet(app.accountId, { id: sheet.id, title: displayTitle }));
      setDriveSheetList((list) =>
        list.map((row) => (row.id === sheet.id ? { id: sheet.id, title: displayTitle } : row)),
      );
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
      invalidateSheetFileList();
      invalidateClientFetch(sheetOwnerCacheKey(sheet.id));
      const next = forgetSheet(app.accountId, sheet.id);
      setLinkedSheets(next);
      setDriveSheetList((list) => list.filter((row) => row.id !== sheet.id));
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
      const listed = await listMarkedDriveFolders();
      const rows = listed.map((folder) => ({
        id: folder.id,
        name: folder.name,
        url: folder.url ?? "",
      }));
      folderCache.set(app.accountId, rows);
      setFolders(rows);
      setFolderNote((note) =>
        rows.length === 0
          ? "ยังไม่มีโฟลเดอร์ชนิดเอกสาร สร้างเอกสารที่ออกเองครั้งแรกแล้วระบบจะสร้างให้"
          : note === "กำลังอ่านโฟลเดอร์" || note.startsWith("ยังไม่มี")
            ? ""
            : note,
      );
    } catch {
      if (!cached?.length) setFolders([]);
      setFolderNote("อ่านโฟลเดอร์ใน Drive ไม่ได้");
    }
  }

  async function refreshFolderList() {
    if (!app.signedIn || folderListRefreshing) return;
    setFolderListRefreshing(true);
    try {
      if (!(folderCache.get(app.accountId)?.length || folders.length)) setFolderNote("กำลังอ่านโฟลเดอร์");
      await loadFolders();
    } finally {
      setFolderListRefreshing(false);
    }
  }

  useEffect(() => {
    if (!folderListOpen || !app.signedIn) return;
    queueMicrotask(() => { void refreshFolderList(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per dialog open
  }, [folderListOpen, app.signedIn, app.accountId]);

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
      invalidateMarkedDriveFolders();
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
      invalidateMarkedDriveFolders();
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

  return (
    <>
      <div className="bento-home bento-settings pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title="ตั้งค่า" icon={UiIcons.settings} />
        </BentoTile>

        <BentoTile span="bento-span-6" className="home-workspace-panel settings-sheet-panel">
          <h2 className="sr-only">Google Sheet</h2>
          <div className="settings-sheet-actions">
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
              disabled={!app.signedIn}
              icon={UiIcons.fileSheet}
              iconClassName="text-ok"
              label="นำเข้าข้อมูล"
              className="home-bento-action-btn"
              aria-haspopup="dialog"
              aria-expanded={sheetConnectOpen}
              onClick={() => setSheetConnectOpen(true)}
            />
            <IconActionButton
              disabled={!app.signedIn}
              icon={UiIcons.sheetList}
              iconClassName="text-emerald"
              label="รายการชีต"
              className="home-bento-action-btn"
              aria-haspopup="dialog"
              aria-expanded={sheetListOpen}
              onClick={() => setSheetListOpen(true)}
            />
            <IconActionButton
              disabled={!app.signedIn}
              icon={UiIcons.driveFolder}
              iconClassName="text-amber"
              label="รายการโฟลเดอร์"
              className="home-bento-action-btn"
              aria-haspopup="dialog"
              aria-expanded={folderListOpen}
              onClick={() => setFolderListOpen(true)}
            />
          </div>
        </BentoTile>

        <CompanySettings bare companies={companies} setCompanies={setCompanies} />

        <BentoTile span="bento-span-6" className="settings-doc-formats-panel home-workspace-panel">
          <IssuedDocFormatsPanel
            layout="settings"
            companies={companies}
            onCompanyUpdate={onCompanyUpdate}
            refreshCompanies={refreshCompanies}
          />
        </BentoTile>

        <BentoTile span="bento-span-6" className="settings-ai-consent home-workspace-panel">
          <ConsentSwitches consent={app.consent} onChange={app.setConsent} />
        </BentoTile>

        {message && inferNoticeKind(message) !== "success" ? (
          <BentoTile plain span="bento-span-6">
            <PageFeedback message={message} onDismiss={() => setMessage("")} />
          </BentoTile>
        ) : null}

        <BentoTile span="bento-span-6" className="settings-developer-support md:hidden">
          <DeveloperSupportPanel className="shell-rail-support flex flex-col pt-1" />
        </BentoTile>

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

      <SettingsFolderListDialog
        open={folderListOpen}
        onDismiss={() => setFolderListOpen(false)}
        titleId={folderListTitleId}
        refreshing={folderListRefreshing}
        onRefresh={() => void refreshFolderList()}
        folders={folders}
        folderNote={folderNote}
        editingId={folderEditingId}
        editingName={folderEditingName}
        renaming={folderRenaming}
        onEditStart={(item) => {
          setFolderEditingId(item.id);
          setFolderEditingName(item.name);
        }}
        onEditName={setFolderEditingName}
        onEditCommit={(item) => void renameFolder(item)}
        onEditCancel={() => setFolderEditingId(null)}
        onRemove={setFolderRemove}
      />

      <ColumnImportDialog
        open={sheetConnectOpen}
        onDismiss={() => setSheetConnectOpen(false)}
        consent={app.consent}
        linkedSheets={linkedSheets}
        activeSpreadsheetId={app.spreadsheetId}
        accountId={app.accountId}
        onImported={(result) => {
          const sheetId = result.spreadsheetId;
          const title = result.title.trim() || "ชีต";
          setLinkedSheets(rememberSheet(app.accountId, { id: sheetId, title: result.title }));
          if (result.mainSpreadsheetId) {
            setLinkedSheets(
              rememberSheet(app.accountId, {
                id: result.mainSpreadsheetId,
                title: result.mainTitle?.trim() || "ฐานข้อมูลรวม",
              }),
            );
            if (!app.spreadsheetId) app.setSpreadsheetId(result.mainSpreadsheetId);
          }
          dropLinkedSheetSchemaCache(app.accountId);
          setMessage(`เพิ่ม ${title} ในรายการชีตแล้ว บันทึก ${result.written} ข้ามซ้ำ ${result.skipped}`);
          setSheetConnectOpen(false);
          const mainId = result.mainSpreadsheetId || app.spreadsheetId;
          if (mainId && (app.spreadsheetId === sheetId || app.spreadsheetId === mainId || !app.spreadsheetId)) {
            void bootstrapCompaniesOnSheet(mainId)
              .then(() => refreshCompanies())
              .catch(() => undefined);
          }
        }}
      />

      <SettingsSheetListDialog
        open={sheetListOpen}
        onDismiss={() => setSheetListOpen(false)}
        titleId={sheetListTitleId}
        accountId={app.accountId}
        activeSpreadsheetId={app.spreadsheetId}
        refreshing={sheetListRefreshing}
        onRefresh={() => void syncSheetListFromDrive(true)}
        sheets={sheetListRefreshing && driveSheetList.length === 0 ? null : driveSheetList}
        schemaCompatibleIds={schemaIds}
        schemaChecking={schemaChecking}
        listLoading={sheetListRefreshing && driveSheetList.length === 0}
        editingId={editingId}
        editingName={editingName}
        renaming={renaming}
        settingMainId={settingMainId}
        downloadingSheetId={downloadingSheetId}
        onSetMain={(sheet) => void setMainLinkedSheet(sheet)}
        onDownload={(sheet) => void downloadSheetXlsx(sheet)}
        onEditStart={(sheet) => {
          setEditingId(sheet.id);
          setEditingName(sheet.title === sheet.id ? "" : sheet.title);
        }}
        onEditName={setEditingName}
        onEditCommit={(sheet) => void renameSheet(sheet)}
        onEditCancel={() => setEditingId(null)}
        onRemove={setRemoveTarget}
      />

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
        confirmLabel={folderRemoving ? "กำลังลบ…" : "ลบ"}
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
        confirmLabel={removing ? "กำลังลบ…" : "ลบ"}
        pending={removing}
        onConfirm={() => {
          if (removeTarget) void removeSheet(removeTarget);
        }}
      />

    </>
  );
}
