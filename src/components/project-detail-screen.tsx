"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ProjectDeleteProgressOverlay } from "@/components/project-delete-progress-overlay";
import { ImportStackSheetSyncButton } from "@/components/import-stack-sheet-sync-button";
import { ImportStackSheetUnsyncButton } from "@/components/import-stack-sheet-unsync-button";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { GlassHint } from "@/components/glass-hint";
import { GlassHintIconButton, PageHeader, PrimaryCtaLink } from "@/components/ui";
import { focusRing } from "@/components/ui-surface";
import { useActiveProject } from "@/hooks/use-active-project";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";
import {
  ProjectExpenseGrid,
  type ProjectExpenseGridHandle,
  type ProjectExpenseRow,
  type ProjectExpenseSheetSyncState,
} from "@/components/project-expense-grid";
import { ProjectExpenseSummary } from "@/components/project-expense-summary";
import { DEFAULT_PROJECT_MARKUP_PCT } from "@/constants/projects";
import type { ProjectExpenseAutosaveStatus } from "@/lib/projects/expense-draft-store";
import type { ProjectExpenseTotals } from "@/lib/projects/expense-rows";
import {
  isPendingProject,
  readPendingProjects,
  removePendingProject,
} from "@/lib/projects/project-pending-store";
import { inferNoticeKind } from "@/lib/notice-kind";
import { cachedClientFetch, invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";

interface ProjectDetail {
  title: string;
  markupPct: number;
  expenseRowCount: number;
  expenses: ProjectExpenseRow[];
}

export function ProjectDetailScreen({ title }: { title: string }) {
  const app = useApp();
  const sheets = useGoogleSheets();
  const router = useRouter();
  const { activeProjectTab, setActiveProjectTab } = useActiveProject();
  const expenseGridRef = useRef<ProjectExpenseGridHandle>(null);
  const syncSmooth = useSmoothPercent();
  const unsyncSmooth = useSmoothPercent();
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [expenseTotals, setExpenseTotals] = useState<ProjectExpenseTotals | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<ProjectExpenseAutosaveStatus>({ kind: "idle" });
  const clearAutosaveStatus = useCallback(() => setAutosaveStatus({ kind: "idle" }), []);
  const [sheetSync, setSheetSync] = useState<ProjectExpenseSheetSyncState>({
    pendingComplete: 0,
    hasIncompleteStarted: false,
    sheetSaved: false,
    canUnsync: false,
  });
  const [syncing, setSyncing] = useState(false);
  const [unsyncing, setUnsyncing] = useState(false);
  const [confirmUnsync, setConfirmUnsync] = useState(false);
  const [projectOnSheet, setProjectOnSheet] = useState(true);

  const load = useCallback(() => {
    if (!sheets.signedIn || !sheets.spreadsheetId || !title) return;
    setLoading(true);
    const spreadsheetId = sheets.spreadsheetId;
    void cachedClientFetch(`sheet:${spreadsheetId}:project:${title}`, async () => {
      const response = await fetch(
        `/api/sheets/projects/item?spreadsheetId=${encodeURIComponent(spreadsheetId)}&title=${encodeURIComponent(title)}`,
      );
      const data = (await response.json()) as { project?: ProjectDetail; error?: string };
      return { ok: response.ok, data };
    })
      .then(({ ok, data }: { ok: boolean; data: { project?: ProjectDetail; error?: string } }) => {
        if (ok && data.project) {
          setDetail({ ...data.project, expenses: data.project.expenses ?? [] });
          setProjectOnSheet(true);
          setMessage("");
          return;
        }
        if (isPendingProject(sheets.accountId, sheets.spreadsheetId, title)) {
          const pending = readPendingProjects(sheets.accountId, sheets.spreadsheetId).find(
            (row) => row.title === title,
          );
          setDetail({
            title,
            markupPct: pending?.markupPct ?? DEFAULT_PROJECT_MARKUP_PCT,
            expenseRowCount: 0,
            expenses: [],
          });
          setProjectOnSheet(false);
          setMessage("");
          return;
        }
        setMessage(data.error ?? "ไม่พบโปรเจกต์นี้");
        setDetail(null);
        setProjectOnSheet(true);
      })
      .catch(() => setMessage("โหลดโปรเจกต์ไม่สำเร็จ ตรวจการเชื่อมต่อแล้วลองใหม่"))
      .finally(() => setLoading(false));
  }, [sheets.accountId, sheets.signedIn, sheets.spreadsheetId, title]);

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  async function saveExpensesToSheet() {
    if (!detail || !expenseGridRef.current || syncing || sheetSync.sheetSaved) return;
    if (!app.online) {
      setMessage("ออฟไลน์ บันทึกเมื่อเชื่อมต่อได้");
      return;
    }
    if (!app.signedIn) {
      setMessage("ล็อกอินก่อนบันทึก");
      return;
    }
    if (sheetSync.pendingComplete === 0) return;
    if (sheetSync.hasIncompleteStarted) {
      setMessage("กรอกรายการที่ค้างให้ครบก่อนบันทึก");
      return;
    }
    setSyncing(true);
    syncSmooth.start();
    setMessage("");
    try {
      syncSmooth.aim(8);
      const result = await expenseGridRef.current.syncToSheet((percent) => syncSmooth.aim(percent));
      if (result.empty) {
        setMessage("บันทึกครบแล้ว");
        return;
      }
      if (!result.ok && !result.failed && !result.error) return;
      if (result.error && result.ok === 0) {
        setMessage(result.error);
        return;
      }
      setActiveProjectTab(detail.title);
      if (result.failed > 0 || result.error) {
        setMessage(
          result.error
            ? `บันทึกได้ ${result.ok} แถว · รอตรวจสอบหรือบันทึก ${result.failed} แถว — ${result.error}`
            : `บันทึกได้ ${result.ok} แถว · ไม่สำเร็จ ${result.failed} แถว`,
        );
        return;
      }
      if (!projectOnSheet) {
        removePendingProject(sheets.accountId, sheets.spreadsheetId, detail.title);
        setProjectOnSheet(true);
        invalidateSpreadsheetClientCache(sheets.spreadsheetId);
        load();
      }
      setMessage(`บันทึกลงชีตแล้ว ${result.ok} แถว`);
    } catch {
      setMessage("ยืนยันผลการบันทึกไม่ได้ กรุณาตรวจสอบค่าใช้จ่ายในชีตก่อนลองอีกครั้ง");
    } finally {
      setSyncing(false);
      syncSmooth.clear();
    }
  }

  async function unsyncExpensesFromSheet() {
    if (!expenseGridRef.current || unsyncing) return;
    if (!app.signedIn) {
      setMessage("ล็อกอินก่อนยกเลิกการบันทึก");
      return;
    }
    setUnsyncing(true);
    unsyncSmooth.start();
    try {
      unsyncSmooth.aim(10);
      const result = await expenseGridRef.current.unsyncLastBatch((percent) => unsyncSmooth.aim(percent));
      if (result.error) {
        setMessage(result.error);
        return;
      }
      setMessage("");
    } catch {
      setMessage("ยืนยันการยกเลิกไม่ได้ กรุณาโหลดหน้าใหม่เพื่อตรวจสอบค่าใช้จ่าย");
    } finally {
      setUnsyncing(false);
      unsyncSmooth.clear();
    }
  }

  async function removeProject() {
    if (!sheets.spreadsheetId || deleting) return;
    setDeleting(true);
    if (!projectOnSheet) {
      try {
        removePendingProject(sheets.accountId, sheets.spreadsheetId, title);
        if (activeProjectTab === title) setActiveProjectTab("");
        router.replace("/projects");
      } finally {
        setDeleting(false);
        setConfirmDelete(false);
      }
      return;
    }
    try {
      const response = await fetch("/api/sheets/projects/item", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spreadsheetId: sheets.spreadsheetId, title }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setConfirmDelete(false);
        setDeleteError(data.error ?? "ติดต่อ Google Sheets ไม่ได้ แท็บในชีตอาจยังอยู่ ลองใหม่");
        return;
      }
      if (activeProjectTab === title) setActiveProjectTab("");
      invalidateSpreadsheetClientCache(sheets.spreadsheetId);
      setConfirmDelete(false);
      router.replace("/projects");
    } finally {
      setDeleting(false);
    }
  }

  if (!sheets.ready) {
    return (
      <div className="space-y-4">
        <PageHeader title={title || "โปรเจกต์"} icon={UiIcons.projects} />
        <p className="text-sm text-muted">กำลังโหลด…</p>
      </div>
    );
  }

  if (!sheets.signedIn || !sheets.spreadsheetId) {
    return (
      <div className="space-y-4">
        <PageHeader title={title || "โปรเจกต์"} icon={UiIcons.projects} />
        <EmptyStateSheetLink />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex min-w-0 flex-wrap items-start gap-2">
        <GlassHint hint="กลับรายการโปรเจกต์" wrapperClassName="shrink-0">
          <Link
            href="/projects"
            className={`glass-btn spring flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-2xl ${focusRing}`}
            aria-label="กลับรายการโปรเจกต์"
          >
            <LucideGlyph icon={UiIcons.chevronLeft} size={22} />
          </Link>
        </GlassHint>
        <div className="min-w-0 flex-1 basis-[12rem]">
          <PageHeader title={title} icon={UiIcons.projects} />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ImportStackSheetSyncButton
            syncing={syncing}
            sheetSaved={sheetSync.sheetSaved}
            syncPercent={syncing ? syncSmooth.display : null}
            disabled={
              !detail ||
              loading ||
              sheetSync.hasIncompleteStarted ||
              sheetSync.pendingComplete === 0
            }
            onClick={() => void saveExpensesToSheet()}
          />
          <ImportStackSheetUnsyncButton
            unsyncing={unsyncing}
            unsyncPercent={unsyncing ? unsyncSmooth.display : null}
            disabled={syncing || unsyncing || loading || !sheetSync.canUnsync}
            onClick={() => setConfirmUnsync(true)}
          />
          <GlassHintIconButton
            hint="ลบโปรเจกต์"
            ariaLabel="ลบโปรเจกต์"
            className="glass-btn-danger min-h-11 min-w-11"
            onClick={() => setConfirmDelete(true)}
          >
            <DeleteTrashGlyph size={20} />
          </GlassHintIconButton>
        </div>
      </div>

      {message ? <StatusNoticeBanner kind={inferNoticeKind(message)}>{message}</StatusNoticeBanner> : null}

      <FadingAutosaveStatusNotice status={autosaveStatus} onClear={clearAutosaveStatus} />

      {!loading && detail ? <ProjectExpenseSummary totals={expenseTotals} /> : null}

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <LucideGlyph icon={UiIcons.loader} size={18} className="animate-spin" aria-hidden />
          กำลังโหลด…
        </p>
      ) : !detail ? (
        <p className="text-sm text-muted">ไม่พบโปรเจกต์นี้</p>
      ) : (
        <section className="min-w-0">
          <ProjectExpenseGrid
            key={JSON.stringify([sheets.accountId, sheets.spreadsheetId, detail.title])}
            ref={expenseGridRef}
            title={detail.title}
            spreadsheetId={sheets.spreadsheetId}
            markupPct={detail.markupPct}
            expenses={detail.expenses}
            disabled={syncing || unsyncing}
            onChange={(patch) =>
              setDetail((prev) =>
                prev
                  ? {
                      ...prev,
                      expenses: patch.expenses,
                      expenseRowCount: patch.expenseRowCount,
                    }
                  : prev,
              )
            }
            onTotalsChange={setExpenseTotals}
            onAutosaveStatus={setAutosaveStatus}
            onSheetSyncState={setSheetSync}
          />
        </section>
      )}

      <ConfirmDialog
        open={confirmUnsync}
        onDismiss={() => !unsyncing && setConfirmUnsync(false)}
        title="ยกเลิกการบันทึกชุดนี้?"
        description="แถวค่าใช้จ่ายที่บันทึกในชุดล่าสุดถูกถอนจากแท็บงานในชีต รายการร่างในเครื่องยังอยู่"
        intent="unsync"
        confirmLabel={unsyncing ? "กำลังยกเลิก…" : "ยกเลิกบันทึก"}
        pending={unsyncing}
        onConfirm={() => {
          setConfirmUnsync(false);
          void unsyncExpensesFromSheet();
        }}
      />

      <ConfirmDialog
        open={confirmDelete && !deleting}
        onDismiss={() => setConfirmDelete(false)}
        title={`ลบโปรเจกต์ ${title}?`}
        description={
          projectOnSheet ? "ลบแท็บในชีตโปรเจกต์ และแถวค่าใช้จ่ายทั้งหมดในแท็บนั้น" : "ถอนโปรเจกต์ที่ยังไม่บันทึกลงชีต"
        }
        confirmLabel="ลบ"
        onConfirm={() => void removeProject()}
      />

      <ProjectDeleteProgressOverlay
        open={deleting}
        projectTitle={title}
        pendingOnly={!projectOnSheet}
      />

      <ConfirmDialog
        open={deleteError != null}
        onDismiss={() => setDeleteError(null)}
        title="ลบโปรเจกต์ไม่สำเร็จ"
        description={deleteError ?? ""}
        confirmLabel="ตกลง"
        tone="notice"
        noticeKind="error"
      />
    </div>
  );
}

/** แสดงเต็มก่อน แล้วหุบเร็วตาม --motion-layout-ms */
const AUTOSAVE_VISIBLE_MS = 2720;
const AUTOSAVE_COLLAPSE_MS = 280;

function FadingAutosaveStatusNotice({
  status,
  onClear,
}: {
  status: ProjectExpenseAutosaveStatus;
  onClear: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [collapse, setCollapse] = useState(false);
  const tick = status.kind === "idle" ? 0 : status.at;

  useEffect(() => {
    if (status.kind === "idle") {
      queueMicrotask(() => {
        setCollapse(false);
        setMounted(false);
      });
      return;
    }
    queueMicrotask(() => {
      setMounted(true);
      setCollapse(false);
    });
    const startCollapse = window.setTimeout(() => setCollapse(true), AUTOSAVE_VISIBLE_MS);
    const done = window.setTimeout(() => {
      onClear();
      setMounted(false);
      setCollapse(false);
    }, AUTOSAVE_VISIBLE_MS + AUTOSAVE_COLLAPSE_MS);
    return () => {
      window.clearTimeout(startCollapse);
      window.clearTimeout(done);
    };
  }, [onClear, status.kind, tick]);

  if (!mounted && status.kind === "idle") return null;

  if (status.kind === "idle") return null;

  return (
    <div
      className={`grid overflow-clip rounded-3xl transition-[grid-template-rows] duration-[var(--motion-layout-ms)] ease-[var(--motion-ease-out)] motion-reduce:duration-0 ${
        collapse ? "grid-rows-[0fr]" : "grid-rows-[1fr]"
      }`}
    >
      <div className="lnw-collapse-inner">
        <StatusNoticeBanner
          kind="error"
          className={`transition-opacity duration-[var(--motion-fade-ms)] ease-[var(--motion-ease-out)] motion-reduce:transition-none ${
            collapse ? "opacity-0" : "opacity-100"
          }`}
        >
          {status.message}
        </StatusNoticeBanner>
      </div>
    </div>
  );
}

function EmptyStateSheetLink() {
  return (
    <p className="text-sm text-muted">
      <PrimaryCtaLink href="/settings" icon={UiIcons.settings}>
        ตั้งค่าชีต
      </PrimaryCtaLink>
    </p>
  );
}