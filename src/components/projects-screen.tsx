"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppDialogShell } from "@/components/app-dialog-shell";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { Button, EmptyState, Field, GlassHintIconButton, PageHeader, PrimaryCtaLink, TextInput } from "@/components/ui";
import { focusRing } from "@/components/ui-surface";
import { useActiveProject } from "@/hooks/use-active-project";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { inferNoticeKind } from "@/lib/notice-kind";

interface ProjectRow {
  title: string;
  markupPct: number;
}

function projectHref(title: string) {
  return `/projects/${encodeURIComponent(title)}`;
}

export function ProjectsScreen() {
  const sheets = useGoogleSheets();
  const { activeProjectTab, setActiveProjectTab } = useActiveProject();
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [message, setMessage] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(() => {
    if (!sheets.signedIn || !sheets.spreadsheetId) return;
    void fetch(`/api/sheets/projects?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`)
      .then((response) => response.json())
      .then((data: { title?: string; projects?: ProjectRow[]; error?: string }) => {
        if (data.error) {
          setMessage(data.error);
          return;
        }
        setProjects(data.projects ?? []);
        setMessage("");
      });
  }, [sheets.signedIn, sheets.spreadsheetId]);

  useEffect(() => {
    load();
  }, [load]);

  async function confirmDeleteProject() {
    if (!sheets.spreadsheetId || !deleteTarget) return;
    setDeleting(true);
    try {
      const response = await fetch("/api/sheets/projects/item", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spreadsheetId: sheets.spreadsheetId, title: deleteTarget }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setMessage(data.error ?? "ลบไม่สำเร็จ");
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
    setCreating(true);
    try {
      const response = await fetch("/api/sheets/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spreadsheetId: sheets.spreadsheetId, title }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; project?: ProjectRow };
      if (!response.ok) {
        setMessage(data.error ?? "สร้าง Project ไม่สำเร็จ");
        return;
      }
      setCreateOpen(false);
      setNewTitle("");
      if (data.project?.title) setActiveProjectTab(data.project.title);
      load();
    } finally {
      setCreating(false);
    }
  }

  if (!sheets.signedIn || !sheets.spreadsheetId) {
    return (
      <div className="space-y-4">
        <PageHeader title="Project" icon={UiIcons.projects} />
        <EmptyState
          title="ยังไม่ได้เชื่อมชีต"
          description="ตั้งค่าชีตก่อน"
          icon={UiIcons.settings}
          action={<PrimaryCtaLink href="/settings" icon={UiIcons.settings}>ตั้งค่า</PrimaryCtaLink>}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title="Project" icon={UiIcons.projects} />
        <Button type="button" variant="primary" className="min-h-11 shrink-0" onClick={() => setCreateOpen(true)}>
          <LucideGlyph icon={UiIcons.addCompareRow} size={20} />
          สร้าง Project
        </Button>
      </div>

      <section
        className="glass-card rounded-3xl border border-[var(--line)] p-3 sm:p-4"
        aria-labelledby="project-active-heading"
      >
        <h2 id="project-active-heading" className="text-sm text-ink">
          Project สำหรับบันทึกบิล
        </h2>
        {activeProjectTab ? (
          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-sm text-muted">{activeProjectTab}</p>
            <Link
              href={projectHref(activeProjectTab)}
              className={`glass-btn spring shrink-0 rounded-xl px-2.5 py-1.5 text-sm text-ink ${focusRing}`}
            >
              <span className="glass-btn-label">เปิดตารางค่าใช้จ่าย</span>
            </Link>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">เปิด Project แล้วกดบันทึกเพื่อใช้แท็บนั้นสำหรับซิงก์บิล</p>
        )}
      </section>

      {message ? <StatusNoticeBanner kind={inferNoticeKind(message)}>{message}</StatusNoticeBanner> : null}

      {projects.length === 0 ? (
        <EmptyState
          title="ยังไม่มี Project ในแอป"
          description="สร้างใหม่ หรือใช้แท็บงานที่มีในชีตแล้ว"
          icon={UiIcons.projects}
          action={
            <Button type="button" variant="primary" onClick={() => setCreateOpen(true)}>
              สร้าง Project
            </Button>
          }
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {projects.map((project) => {
            const active = project.title === activeProjectTab;
            return (
              <li
                key={project.title}
                className="glass-card flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--line)] p-3"
              >
                <span className="inline-flex shrink-0 text-emerald" aria-hidden>
                  <LucideGlyph icon={UiIcons.projects} size={22} />
                </span>
                <Link
                  href={projectHref(project.title)}
                  className={`min-w-0 flex-1 basis-[10rem] rounded-xl outline-none ${focusRing}`}
                >
                  <p className="text-sm text-ink">{project.title}</p>
                  <p className="text-xs text-muted">มาร์กอัป {project.markupPct}%</p>
                </Link>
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

      <ConfirmDialog
        open={deleteTarget != null}
        onDismiss={() => !deleting && setDeleteTarget(null)}
        title={deleteTarget ? `ลบ Project ${deleteTarget}?` : "ลบ Project?"}
        description="ลบแท็บงานและแท็บ meta ในชีต"
        confirmLabel={deleting ? "กำลังลบ…" : "ลบ"}
        pending={deleting}
        onConfirm={() => void confirmDeleteProject()}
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
            description="สร้างแท็บค่าใช้จ่ายและแท็บ meta ในชีตที่เชื่อมอยู่"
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