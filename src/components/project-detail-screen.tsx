"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { StatusNoticeBanner } from "@/components/status-notice-banner";
import { Button, GlassHintIconButton, PageHeader, PrimaryCtaLink } from "@/components/ui";
import { focusRing } from "@/components/ui-surface";
import { useActiveProject } from "@/hooks/use-active-project";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { ProjectExpenseGrid, type ProjectExpenseRow } from "@/components/project-expense-grid";
import { ProjectExpenseSummary } from "@/components/project-expense-summary";
import type { ProjectExpenseTotals } from "@/lib/projects/expense-rows";
import { inferNoticeKind } from "@/lib/notice-kind";

interface ProjectDetail {
  title: string;
  markupPct: number;
  note: string;
  expenseRowCount: number;
  expenses: ProjectExpenseRow[];
  milestones: {
    milestone: string;
    milestoneDate: string;
    calendarEventId: string;
    note: string;
  }[];
}

export function ProjectDetailScreen({ title }: { title: string }) {
  const sheets = useGoogleSheets();
  const router = useRouter();
  const { activeProjectTab, setActiveProjectTab } = useActiveProject();
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [expenseTotals, setExpenseTotals] = useState<ProjectExpenseTotals | null>(null);

  const load = useCallback(() => {
    if (!sheets.signedIn || !sheets.spreadsheetId || !title) return;
    setLoading(true);
    void fetch(
      `/api/sheets/projects/item?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}&title=${encodeURIComponent(title)}`,
    )
      .then((response) => response.json())
      .then((data: { project?: ProjectDetail; error?: string }) => {
        if (data.error) {
          setMessage(data.error);
          setDetail(null);
          return;
        }
        const project = data.project;
        if (!project) return;
        setDetail({ ...project, expenses: project.expenses ?? [] });
        setMessage("");
      })
      .finally(() => setLoading(false));
  }, [sheets.signedIn, sheets.spreadsheetId, title]);

  useEffect(() => {
    load();
  }, [load]);

  function save() {
    if (!detail) return;
    setActiveProjectTab(detail.title);
    setMessage(`ตั้ง ${detail.title} เป็น Project สำหรับบันทึกบิลแล้ว`);
  }

  async function removeProject() {
    if (!sheets.spreadsheetId) return;
    setDeleting(true);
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
      router.replace("/projects");
    } finally {
      setDeleting(false);
    }
  }

  if (!sheets.signedIn || !sheets.spreadsheetId) {
    return (
      <div className="space-y-4">
        <PageHeader title={title || "Project"} icon={UiIcons.projects} />
        <EmptyStateSheetLink />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex min-w-0 flex-wrap items-start gap-2">
        <Link
          href="/projects"
          className={`glass-btn spring flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-2xl ${focusRing}`}
          aria-label="กลับรายการ Project"
        >
          <LucideGlyph icon={UiIcons.chevronLeft} size={22} />
        </Link>
        <div className="min-w-0 flex-1 basis-[12rem]">
          <PageHeader title={title} icon={UiIcons.projects} />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="primary"
            className="min-h-11"
            disabled={!detail || loading}
            onClick={save}
          >
            บันทึก
          </Button>
          <GlassHintIconButton
            hint="ลบ Project"
            ariaLabel="ลบ Project"
            className="glass-btn-danger min-h-11 min-w-11"
            onClick={() => setConfirmDelete(true)}
          >
            <LucideGlyph icon={UiIcons.trash} size={20} className="text-[var(--color-destructive)]" />
          </GlassHintIconButton>
        </div>
      </div>

      {message ? <StatusNoticeBanner kind={inferNoticeKind(message)}>{message}</StatusNoticeBanner> : null}

      {!loading && detail ? <ProjectExpenseSummary totals={expenseTotals} /> : null}

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <LucideGlyph icon={UiIcons.loader} size={18} className="animate-spin" aria-hidden />
          กำลังโหลด…
        </p>
      ) : !detail ? (
        <p className="text-sm text-muted">ไม่พบ Project นี้</p>
      ) : (
        <section className="min-w-0">
          <ProjectExpenseGrid
            title={detail.title}
            spreadsheetId={sheets.spreadsheetId}
            markupPct={detail.markupPct}
            expenses={detail.expenses}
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
          />
        </section>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onDismiss={() => !deleting && setConfirmDelete(false)}
        title={`ลบ Project ${title}?`}
        description="ลบแท็บงานและแท็บ meta ในชีต"
        confirmLabel={deleting ? "กำลังลบ…" : "ลบ"}
        pending={deleting}
        onConfirm={() => void removeProject()}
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