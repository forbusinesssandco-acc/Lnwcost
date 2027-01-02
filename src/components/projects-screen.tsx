"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppDialogShell } from "@/components/app-dialog-shell";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { ProjectDeleteProgressOverlay } from "@/components/project-delete-progress-overlay";
import {
  Button,
  EmptyState,
  Field,
  GlassHintIconButton,
  PageHeader,
  TextInput,
  operateRecordListClass,
  operateRecordRowClass,
} from "@/components/ui";
import { BentoTile, focusRing } from "@/components/ui-surface";
import { useActiveProject } from "@/hooks/use-active-project";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { DEFAULT_PROJECT_MARKUP_PCT, isProjectCostTab } from "@/constants/projects";
import { inferNoticeKind } from "@/lib/notice-kind";
import { cachedClientFetch, invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";
import { renameProjectExpenseStorage } from "@/lib/projects/expense-draft-store";
import {
  addPendingProject,
  isPendingProject,
  readPendingProjects,
  removePendingProject,
  renamePendingProject,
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
  return <SheetProjects key={JSON.stringify([sheets.accountId, sheets.spreadsheetId])} sheets={sheets} />;
}

function SheetProjects({ sheets }: { sheets: ReturnType<typeof useGoogleSheets> }) {
  const loadSequence = useRef(0);
  const router = useRouter();
  const { activeProjectTab, setActiveProjectTab } = useActiveProject();
  const [sheetProjects, setSheetProjects] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deletePendingOnly, setDeletePendingOnly] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [renaming, setRenaming] = useState(false);

  const load = useCallback(() => {
    if (!sheets.signedIn || !sheets.spreadsheetId) return;
    const sequence = ++loadSequence.current;
    const spreadsheetId = sheets.spreadsheetId;
    setLoading(true);
    void cachedClientFetch(`sheet:${spreadsheetId}:projects`, async () => {
      const response = await fetch(`/api/sheets/projects?spreadsheetId=${encodeURIComponent(spreadsheetId)}`);
      const data = (await response.json()) as { projects?: ProjectRow[]; error?: string };
      if (!response.ok || data.error) throw new Error(data.error ?? "โหลดรายการโปรเจกต์ไม่สำเร็จ");
      return data;
    })
      .then((data) => {
        if (sequence !== loadSequence.current) return;
        setSheetProjects(data.projects ?? []);
        setMessage("");
      })
      .catch((error: unknown) => {
        if (sequence !== loadSequence.current) return;
        setSheetProjects([]);
        setMessage(error instanceof Error ? error.message : "โหลดรายการโปรเจกต์ไม่สำเร็จ");
      })
      .finally(() => {
        if (sequence === loadSequence.current) setLoading(false);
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
    let active = true;
    queueMicrotask(() => {
      if (active) load();
    });
    return () => { active = false; };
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
      invalidateSpreadsheetClientCache(sheets.spreadsheetId);
      load();
    } finally {
      setDeleting(false);
    }
  }

  function openRename(title: string) {
    setRenameTarget(title);
    setRenameTitle(title);
    setMessage("");
  }

  async function submitRename() {
    if (!sheets.spreadsheetId || !renameTarget || renaming) return;
    const nextTitle = renameTitle.trim();
    if (!nextTitle) {
      setMessage("ใส่ชื่อโปรเจกต์");
      return;
    }
    if (!isProjectCostTab(nextTitle)) {
      setMessage("ชื่อโปรเจกต์สงวนหรือไม่ถูกต้อง");
      return;
    }
    if (nextTitle === renameTarget) {
      setRenameTarget(null);
      return;
    }
    if (
      projects.some((row) => row.title === nextTitle) ||
      isPendingProject(sheets.accountId, sheets.spreadsheetId, nextTitle)
    ) {
      setMessage("มีโปรเจกต์นี้ในรายการแล้ว");
      return;
    }
    const pendingOnly =
      isPendingProject(sheets.accountId, sheets.spreadsheetId, renameTarget) &&
      !sheetProjects.some((row) => row.title === renameTarget);
    setRenaming(true);
    try {
      if (pendingOnly) {
        const error = renamePendingProject(sheets.accountId, sheets.spreadsheetId, renameTarget, nextTitle);
        if (error) {
          setMessage(error);
          return;
        }
        setSheetProjects((rows) => rows.slice());
      } else {
        const response = await fetch("/api/sheets/projects/item", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            spreadsheetId: sheets.spreadsheetId,
            title: renameTarget,
            nextTitle,
          }),
        });
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        if (!response.ok) {
          setMessage(data.error ?? "เปลี่ยนชื่อโปรเจกต์ไม่สำเร็จ");
          return;
        }
        if (isPendingProject(sheets.accountId, sheets.spreadsheetId, renameTarget)) {
          renamePendingProject(sheets.accountId, sheets.spreadsheetId, renameTarget, nextTitle);
        }
        invalidateSpreadsheetClientCache(sheets.spreadsheetId);
        load();
      }
      renameProjectExpenseStorage(sheets.accountId, sheets.spreadsheetId, renameTarget, nextTitle);
      if (activeProjectTab === renameTarget) setActiveProjectTab(nextTitle);
      setRenameTarget(null);
    } finally {
      setRenaming(false);
    }
  }

  async function submitCreate() {
    if (!sheets.spreadsheetId) return;
    const title = newTitle.trim();
    if (!title) {
      setMessage("ใส่ชื่อโปรเจกต์");
      return;
    }
    if (!isProjectCostTab(title)) {
      setMessage("ชื่อโปรเจกต์สงวนหรือไม่ถูกต้อง");
      return;
    }
    if (sheetProjects.some((row) => row.title === title) || isPendingProject(sheets.accountId, sheets.spreadsheetId, title)) {
      setMessage("มีโปรเจกต์นี้ในรายการแล้ว");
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

  if (!sheets.ready) {
    return (
      <div className="bento-home pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title="โปรเจกต์" icon={UiIcons.projects} />
        </BentoTile>
        <BentoTile span="bento-span-6" className="operate-list-panel">
          <p className="py-4 text-sm text-muted">กำลังโหลด…</p>
        </BentoTile>
      </div>
    );
  }

  if (!sheets.signedIn || !sheets.spreadsheetId) {
    return (
      <div className="bento-home pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title="โปรเจกต์" icon={UiIcons.projects} />
        </BentoTile>
        <BentoTile span="bento-span-6" className="operate-list-panel">
          <p className="max-w-full overflow-x-auto py-4 text-sm text-muted whitespace-nowrap">
            สร้างโปรเจกต์ กรอกข้อมูล และกำหนดส่วนบวกเพิ่มสำหรับแต่ละงาน
          </p>
        </BentoTile>
      </div>
    );
  }

  return (
    <div className="bento-home pb-6 md:pb-8">
      <BentoTile plain span="bento-span-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PageHeader title="โปรเจกต์" icon={UiIcons.projects} />
          <Button type="button" variant="primary" className="min-h-11 shrink-0" onClick={() => setCreateOpen(true)}>
            <LucideGlyph icon={UiIcons.addCompareRow} size={20} />
            สร้างโปรเจกต์
          </Button>
        </div>
      </BentoTile>

      {message ? (
        <BentoTile span="bento-span-6">
          <StatusNoticeBanner kind={inferNoticeKind(message)}>{message}</StatusNoticeBanner>
        </BentoTile>
      ) : null}

      <BentoTile span="bento-span-6" className="operate-list-panel">
        {loading && projects.length === 0 ? (
          <p className="py-4 text-sm text-muted">กำลังโหลด…</p>
        ) : projects.length === 0 ? (
          <EmptyState
            unframed
            title="ยังไม่มีโปรเจกต์"
            description="สร้างชื่อแท็บงาน แล้วบันทึกลงชีตจากหน้ารายละเอียดเมื่อพร้อม"
            icon={UiIcons.projects}
            action={
              <Button type="button" variant="primary" onClick={() => setCreateOpen(true)}>
                สร้างโปรเจกต์
              </Button>
            }
          />
        ) : (
          <ul className={operateRecordListClass} aria-label="รายการโปรเจกต์">
          {projects.map((project) => (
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
                <GlassHintIconButton
                  hint="แก้ไขชื่อโปรเจกต์"
                  ariaLabel={`แก้ไขชื่อโปรเจกต์ ${project.title}`}
                  className="shrink-0"
                  onClick={() => openRename(project.title)}
                >
                  <LucideGlyph icon={UiIcons.pencilLine} size={18} />
                </GlassHintIconButton>
                <GlassHintIconButton
                  hint="ลบโปรเจกต์"
                  ariaLabel={`ลบโปรเจกต์ ${project.title}`}
                  className="glass-btn-danger shrink-0"
                  onClick={() => setDeleteTarget(project.title)}
                >
                  <DeleteTrashGlyph size={18} />
                </GlassHintIconButton>
                <Link
                  href={projectHref(project.title)}
                  className={`glass-btn spring ml-auto shrink-0 md:ml-0 ${focusRing}`}
                  aria-label={`เปิด ${project.title}`}
                >
                  <LucideGlyph icon={UiIcons.chevron} size={20} className="text-muted" />
                </Link>
              </li>
          ))}
          </ul>
        )}
      </BentoTile>

      <ConfirmDialog
        open={deleteTarget != null && !deleting}
        onDismiss={() => setDeleteTarget(null)}
        title={deleteTarget ? `ลบโปรเจกต์ ${deleteTarget}?` : "ลบโปรเจกต์?"}
        description={
          deleteTarget &&
          isPendingProject(sheets.accountId, sheets.spreadsheetId, deleteTarget) &&
          !sheetProjects.some((row) => row.title === deleteTarget)
            ? "ถอนโปรเจกต์ที่ยังไม่บันทึกลงชีต"
            : "ลบแท็บในชีตโปรเจกต์ และแถวค่าใช้จ่ายทั้งหมดในแท็บนั้น"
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
        title="ลบโปรเจกต์ไม่สำเร็จ"
        description={deleteError ?? ""}
        confirmLabel="ตกลง"
        tone="notice"
        noticeKind="error"
      />

      <DismissibleOverlay
        open={renameTarget != null}
        onDismiss={() => !renaming && setRenameTarget(null)}
        dismissOnEscape={!renaming}
        dismissOnScrim={!renaming}
        contentClassName="mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]"
      >
        <div role="dialog" aria-modal="true" aria-busy={renaming} aria-labelledby="rename-project-title">
          <AppDialogShell
            titleId="rename-project-title"
            title="แก้ไขชื่อโปรเจกต์"
            icon={<LucideGlyph icon={UiIcons.pencilLine} size={22} className="text-emerald" />}
            iconToneClass="app-dialog-icon--info"
            actions={
              <div className="flex w-full flex-col gap-3 text-start">
                <Field label="ชื่อแท็บงาน" htmlFor="rename-project-name">
                  <TextInput
                    id="rename-project-name"
                    value={renameTitle}
                    onChange={(event) => setRenameTitle(event.target.value)}
                    autoComplete="off"
                    disabled={renaming}
                    aria-disabled={renaming}
                  />
                </Field>
                <Button
                  type="button"
                  variant="primary"
                  className="w-full"
                  disabled={renaming || !renameTitle.trim()}
                  aria-live="polite"
                  onClick={() => void submitRename()}
                >
                  {renaming ? (
                    <>
                      <LucideGlyph icon={UiIcons.loader} size={20} className="animate-spin" aria-hidden />
                      กำลังบันทึก…
                    </>
                  ) : (
                    "บันทึก"
                  )}
                </Button>
              </div>
            }
          />
        </div>
      </DismissibleOverlay>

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
            title="สร้างโปรเจกต์"
            icon={<LucideGlyph icon={UiIcons.projects} size={22} className="text-emerald" />}
            iconToneClass="app-dialog-icon--info"
            actions={
              <div className="flex w-full flex-col gap-3 text-start">
                <Field label="ชื่อแท็บงาน" htmlFor="project-title">
                  <TextInput
                    id="project-title"
                    value={newTitle}
                    onChange={(event) => setNewTitle(event.target.value)}
                    placeholder="เช่น โปรเจกต์ 1"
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