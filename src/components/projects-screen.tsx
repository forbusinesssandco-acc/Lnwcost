"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppDialogShell } from "@/components/app-dialog-shell";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { ProjectDeleteProgressOverlay } from "@/components/project-delete-progress-overlay";
import {
  Button,
  EmptyState,
  Field,
  GlassHintIconButton,
  PageHeader,
  PrimaryCtaLink,
  TextInput,
  operateRecordListClass,
  operateRecordRowClass,
} from "@/components/ui";
import { BentoTile, SectionHead, focusRing } from "@/components/ui-surface";
import { useActiveProject } from "@/hooks/use-active-project";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { DEFAULT_PROJECT_MARKUP_PCT, isProjectCostTab } from "@/constants/projects";
import { inferNoticeKind } from "@/lib/notice-kind";
import {
  addPendingProject,
  isPendingProject,
  readPendingProjects,
  removePendingProject,
} from "@/lib/projects/project-pending-store";

interface ProjectRow {
  title: string;
  markupPct: number;
  pending?: boolean;
}

function projectHref(title: string) {
  return `/projects/${encodeURIComponent(title)}`;
}

export function ProjectsScreen() {
  const sheets = useGoogleSheets();
  const router = useRouter();
  const { activeProjectTab, setActiveProjectTab } = useActiveProject();
  const [sheetProjects, setSheetProjects] = useState<ProjectRow[]>([]);
  const [message, setMessage] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deletePendingOnly, setDeletePendingOnly] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!sheets.signedIn || !sheets.spreadsheetId) return;
    void fetch(`/api/sheets/projects?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`)
      .then((response) => response.json())
      .then((data: { title?: string; projects?: ProjectRow[]; error?: string }) => {
        if (data.error) {
          setMessage(data.error);
          return;
        }
        setSheetProjects(data.projects ?? []);
        setMessage("");
      });
  }, [sheets.signedIn, sheets.spreadsheetId]);

  const projects = useMemo(() => {
    if (!sheets.spreadsheetId) return sheetProjects;
    const onSheet = new Set(sheetProjects.map((row) => row.title));
    const pendingOnly = readPendingProjects(sheets.accountId, sheets.spreadsheetId)
      .filter((row) => !onSheet.has(row.title))
      .map((row) => ({ ...row, pending: true as const }));
    return [...sheetProjects, ...pendingOnly].sort((left, right) =>
      left.title.localeCompare(right.title, "th"),
    );
  }, [sheetProjects, sheets.accountId, sheets.spreadsheetId]);

  useEffect(() => {
    load();
  }, [load]);

  async function confirmDeleteProject() {
    if (!sheets.spreadsheetId || !deleteTarget || deleting) return;
    const pendingOnly =
      isPendingProject(sheets.accountId, sheets.spreadsheetId, deleteTarget) &&
      !sheetProjects.some((row) => row.title === deleteTarget);
    setDeletePendingOnly(pendingOnly);
    setDeleting(true);
    if (pendingOnly) {
      try {
        removePendingProject(sheets.accountId, sheets.spreadsheetId, deleteTarget);
        if (activeProjectTab === deleteTarget) setActiveProjectTab("");
      } finally {
        setDeleting(false);
        setDeleteTarget(null);
      }
      return;
    }
    try {
      const response = await fetch("/api/sheets/projects/item", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spreadsheetId: sheets.spreadsheetId, title: deleteTarget }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setDeleteTarget(null);
        setDeleteError(data.error ?? "ติดต่อ Google Sheets ไม่ได้ แท็บในชีตอาจยังอยู่ ลองใหม่");
        return;
      }
      if (activeProjectTab === deleteTarget) setActiveProjectTab("");
      setDeleteTarget(null);
      load();
    } finally {
      setDeleting(false);
    }
  }

  async function submitCreate() {
    if (!sheets.spreadsheetId) return;
    const title = newTitle.trim();
    if (!title) {
      setMessage("ใส่ชื่อ Project");
      return;
    }
    if (!isProjectCostTab(title)) {
      setMessage("ชื่อ Project สงวนหรือไม่ถูกต้อง");
      return;
    }
    if (sheetProjects.some((row) => row.title === title) || isPendingProject(sheets.accountId, sheets.spreadsheetId, title)) {
      setMessage("มี Project นี้ในรายการแล้ว");
      return;
    }
    setCreating(true);
    try {
      const error = addPendingProject(sheets.accountId, sheets.spreadsheetId, {
        title,
        markupPct: DEFAULT_PROJECT_MARKUP_PCT,
      });
      if (error) {
        setMessage(error);
        return;
      }
      setCreateOpen(false);
      setNewTitle("");
      setActiveProjectTab(title);
      router.push(projectHref(title));
    } finally {
      setCreating(false);
    }
  }

  if (!sheets.signedIn || !sheets.spreadsheetId) {
    return (
      <div className="bento-home pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader
            title="Project"
            hint="แท็บงานในชีต มาร์กอัปและค่าใช้จ่ายกรอกมือ"
            icon={UiIcons.projects}
          />
        </BentoTile>
        <BentoTile span="bento-span-6" className="operate-list-panel">
          <EmptyState
            unframed
            title="ยังไม่ได้เชื่อมชีต"
            description="เลือกชีตหลักในตั้งค่าก่อนสร้าง Project"
            icon={UiIcons.settings}
            action={<PrimaryCtaLink href="/settings" icon={UiIcons.settings}>ตั้งค่า</PrimaryCtaLink>}
          />
        </BentoTile>
      </div>
    );
  }

  return (
    <div className="bento-home pb-6 md:pb-8">
      <BentoTile plain span="bento-span-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <PageHeader
            title="Project"
            hint="แท็บงานในชีต มาร์กอัปและค่าใช้จ่ายกรอกมือ"
            icon={UiIcons.projects}
          />
          <Button type="button" variant="primary" className="min-h-11 shrink-0" onClick={() => setCreateOpen(true)}>
            <LucideGlyph icon={UiIcons.addCompareRow} size={20} />
            สร้าง Project
          </Button>
        </div>
      </BentoTile>

      {message ? (
        <BentoTile span="bento-span-6">
          <StatusNoticeBanner kind={inferNoticeKind(message)}>{message}</StatusNoticeBanner>
        </BentoTile>
      ) : null}

      <BentoTile span="bento-span-6" className="operate-list-panel">
        <SectionHead icon={UiIcons.projects} title="รายการ Project" hint="กดชื่อเพื่อเปิดแท็บงานในชีต" />
        {projects.length === 0 ? (
          <EmptyState
            unframed
            title="ยังไม่มี Project"
            description="สร้างชื่อแท็บงาน แล้วบันทึกลงชีตจากหน้ารายละเอียดเมื่อพร้อม"
            icon={UiIcons.projects}
            action={
              <Button type="button" variant="primary" onClick={() => setCreateOpen(true)}>
                สร้าง Project
              </Button>
            }
          />
        ) : (
          <ul className={operateRecordListClass} aria-label="รายการ Project">
          {projects.map((project) => {
            const active = project.title === activeProjectTab;
            return (
              <li key={project.title} className={operateRecordRowClass}>
                <Link
                  href={projectHref(project.title)}
                  className={`min-w-0 flex-1 basis-[10rem] rounded-xl outline-none ${focusRing}`}
                >
                  <p className="text-sm text-ink underline-offset-2 transition-colors duration-150 hover:text-emerald hover:underline">
                    {project.title}
                  </p>
                </Link>
                {project.pending ? (
                  <span className="glass-chip shrink-0 rounded-xl px-2 py-1 text-xs text-muted">ยังไม่ลงชีต</span>
                ) : null}
                {active ? (
                  <span className="glass-chip shrink-0 rounded-xl px-2 py-1 text-xs text-emerald">ใช้งานอยู่</span>
                ) : (
                  <Button
                    type="button"
                    variant="quiet"
                    className="!min-h-9 shrink-0 px-2.5 text-xs"
                    onClick={() => setActiveProjectTab(project.title)}
                  >
                    ตั้งเป็นปัจจุบัน
                  </Button>
                )}
                <GlassHintIconButton
                  hint="ลบ Project"
                  ariaLabel={`ลบ Project ${project.title}`}
                  className="glass-btn-danger shrink-0"
                  onClick={() => setDeleteTarget(project.title)}
                >
                  <LucideGlyph icon={UiIcons.trash} size={18} className="text-[var(--color-destructive)]" />
                </GlassHintIconButton>
                <Link
                  href={projectHref(project.title)}
                  className={`glass-btn spring ml-auto shrink-0 md:ml-0 ${focusRing}`}
                  aria-label={`เปิด ${project.title}`}
                >
                  <LucideGlyph icon={UiIcons.chevron} size={20} className="text-muted" />
                </Link>
              </li>
            );
          })}
          </ul>
        )}
      </BentoTile>

      <ConfirmDialog
        open={deleteTarget != null && !deleting}
        onDismiss={() => setDeleteTarget(null)}
        title={deleteTarget ? `ลบ Project ${deleteTarget}?` : "ลบ Project?"}
        description={
          deleteTarget &&
          isPendingProject(sheets.accountId, sheets.spreadsheetId, deleteTarget) &&
          !sheetProjects.some((row) => row.title === deleteTarget)
            ? "ถอน Project ที่ยังไม่บันทึกลงชีต"
            : "ลบแท็บงานและแท็บ meta ในชีต"
        }
        confirmLabel="ลบ"
        onConfirm={() => void confirmDeleteProject()}
      />

      <ProjectDeleteProgressOverlay
        open={deleting}
        projectTitle={deleteTarget ?? ""}
        pendingOnly={deletePendingOnly}
      />

      <ConfirmDialog
        open={deleteError != null}
        onDismiss={() => setDeleteError(null)}
        title="ลบ Project ไม่สำเร็จ"
        description={deleteError ?? ""}
        confirmLabel="ตกลง"
        tone="notice"
        noticeKind="error"
      />

      <DismissibleOverlay
        open={createOpen}
        onDismiss={() => !creating && setCreateOpen(false)}
        dismissOnEscape={!creating}
        dismissOnScrim={!creating}
        contentClassName="mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]"
      >
        <div role="dialog" aria-modal="true" aria-busy={creating} aria-labelledby="create-project-title">
          <AppDialogShell
            titleId="create-project-title"
            title="สร้าง Project"
            description="ตั้งชื่อแท็บงาน — บันทึกลงชีตเมื่อกดปุ่มเมฆในหน้ารายละเอียด"
            icon={<LucideGlyph icon={UiIcons.projects} size={22} className="text-emerald" />}
            iconToneClass="app-dialog-icon--info"
            actions={
              <div className="flex w-full flex-col gap-3 text-start">
                <Field label="ชื่อแท็บงาน" htmlFor="project-title">
                  <TextInput
                    id="project-title"
                    value={newTitle}
                    onChange={(event) => setNewTitle(event.target.value)}
                    placeholder="เช่น QA Jig Nissen"
                    autoComplete="off"
                    disabled={creating}
                    aria-disabled={creating}
                  />
                </Field>
                <Button
                  type="button"
                  variant="primary"
                  className="w-full"
                  disabled={creating || !newTitle.trim()}
                  aria-live="polite"
                  onClick={() => void submitCreate()}
                >
                  {creating ? (
                    <>
                      <LucideGlyph icon={UiIcons.loader} size={20} className="animate-spin" aria-hidden />
                      กำลังสร้าง…
                    </>
                  ) : (
                    "สร้าง"
                  )}
                </Button>
              </div>
            }
          />
        </div>
      </DismissibleOverlay>
    </div>
  );
}