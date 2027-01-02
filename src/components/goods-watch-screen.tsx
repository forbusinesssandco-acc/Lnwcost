"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarCheck, CalendarDays, ClockAlert, Search, Settings2 } from "lucide-react";
import { GlassSelect, type GlassSelectOption } from "@/components/glass-select";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DocumentLightbox } from "@/components/import-quote-document-preview";
import {
  BentoTile,
  Button,
  EmptyState,
  GlassHintIconButton,
  PageHeader,
  SectionHead,
  TextInput,
  ThaiDateInput,
  focusRing,
  operateRecordListClass,
} from "@/components/ui";
import { IconActionButton } from "@/components/ui-surface";
import { ISSUED_DOC_KINDS } from "@/constants/sheets";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import { formatDisplayDate } from "@/lib/dates";
import {
  GOODS_WATCH_LINK_ISSUED_LABEL,
  GOODS_WATCH_MANUAL_LABEL,
  bangkokWorkDate,
  isoDate,
  isOverdue,
  isWorkItemDone,
  isWorkItemOverdue,
  monthCells,
  workItemDates,
  type GoodsWatchItem,
  type WorkBoard,
  type WorkChecklistItem,
  type WorkEvent,
  type WorkStatus,
} from "@/lib/goods-watch";
import { capturedDocTypeLabel } from "@/lib/notice-copy";
import { issuedDocKindLabel } from "@/lib/po/issued-doc-labels";
import { WorkStatusTonePicker } from "@/components/work-status-tone-picker";
import { cachedClientFetch, invalidateSpreadsheetClientCache } from "@/lib/sheets/client-fetch-cache";

type IssuedOption = { salesDocId: string; kind: string; number: string; counterpartyName: string; driveFileId: string };
type AddMode = "issued" | "manual";
type PendingRemove = { kind: "item" | "check" | "status"; id: string; title: string };

const composeFieldClass = "min-h-11 text-sm";
const statusRowInputClass = "min-h-9 text-sm";
const composeDateClass = "min-h-11 !h-11 !max-h-11 !px-2 text-center text-sm";
const WEEKDAYS = ["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"];
const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const EMPTY_BOARD: WorkBoard = { items: [], checklist: [], events: [], statuses: [] };
const COMPOSE_NO_ISSUED_DOCS_MSG = "ยังไม่มีเอกสารที่ออกในชีตนี้";
const COMPOSE_NO_ISSUED_IN_KIND_MSG = "ไม่มีเอกสารในชนิดนี้";
const COMPOSE_PICK_ISSUED_KIND_FIRST_MSG = "เลือกชนิดเอกสารก่อน";
const COMPOSE_NO_PROJECTS_MSG = "ยังไม่มีโปรเจกต์ในชีตนี้";

function kindLabel(item: GoodsWatchItem): string {
  if (item.source === "manual") return GOODS_WATCH_MANUAL_LABEL;
  if (item.source === "captured") return capturedDocTypeLabel(item.docKind === "bill" ? "bill" : "quote");
  return issuedDocKindLabel(item.docKind || (item.source === "po" ? "po" : item.docKind));
}

export function GoodsWatchScreen() {
  const sheets = useGoogleSheets();
  return <WorkBoardScreen key={JSON.stringify([sheets.accountId, sheets.spreadsheetId])} sheets={sheets} />;
}

function WorkBoardScreen({ sheets }: { sheets: ReturnType<typeof useGoogleSheets> }) {
  const [today, setToday] = useState("");
  const [board, setBoard] = useState<WorkBoard>(EMPTY_BOARD);
  const [error, setError] = useState("");
  const [reloadNeeded, setReloadNeeded] = useState(false);
  const loadSequence = useRef(0);
  const saving = useRef(false);
  const retries = useRef(new Map<string, string>());
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [composeMounted, setComposeMounted] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [addMode, setAddMode] = useState<AddMode | "">("");
  const [issuedKind, setIssuedKind] = useState("");
  const [issuedDocs, setIssuedDocs] = useState<IssuedOption[]>([]);
  const [issuedId, setIssuedId] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [manualDetail, setManualDetail] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [projectTitle, setProjectTitle] = useState("");
  const [projects, setProjects] = useState<string[]>([]);
  const [cursor, setCursor] = useState({ year: 0, month: 0 });
  const [selected, setSelected] = useState("");
  const [openId, setOpenId] = useState("");
  const [pending, setPending] = useState<PendingRemove | null>(null);
  const [filterKind, setFilterKind] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterProject, setFilterProject] = useState("");
  const [checkTitle, setCheckTitle] = useState("");
  const [checkDate, setCheckDate] = useState("");
  const [eventNote, setEventNote] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [statusDraft, setStatusDraft] = useState<WorkStatus[]>([]);
  const [editingStatus, setEditingStatus] = useState(false);
  const [preview, setPreview] = useState<{ url: string; bytes: ArrayBuffer; name: string; label: string } | null>(null);

  useEffect(() => {
    if (adding) {
      queueMicrotask(() => setComposeMounted(true));
      const frame = requestAnimationFrame(() => setComposeOpen(true));
      return () => cancelAnimationFrame(frame);
    }
    queueMicrotask(() => setComposeOpen(false));
    const hide = window.setTimeout(() => setComposeMounted(false), 280);
    return () => window.clearTimeout(hide);
  }, [adding]);

  const draftsOpen = useRef({ adding, openId });
  useEffect(() => {
    draftsOpen.current = { adding, openId };
  }, [adding, openId]);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    const iso = bangkokWorkDate(new Date());
    setToday(iso);
    setFollowUpDate(iso);
    setCheckDate(iso);
    setEventDate(iso);
    setSelected(iso);
    const [year, month] = iso.split("-").map(Number);
    setCursor({ year, month });
    /* eslint-enable react-hooks/set-state-in-effect */
    let previous = iso;
    function refreshDay() {
      const next = bangkokWorkDate(new Date());
      if (next === previous) return;
      const old = previous;
      previous = next;
      setToday(next);
      if (!draftsOpen.current.adding) setFollowUpDate((value) => value === old ? next : value);
      if (!draftsOpen.current.openId) {
        setCheckDate((value) => value === old ? next : value);
        setEventDate((value) => value === old ? next : value);
      }
    }
    const timer = window.setInterval(refreshDay, 30_000);
    window.addEventListener("focus", refreshDay);
    document.addEventListener("visibilitychange", refreshDay);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshDay);
      document.removeEventListener("visibilitychange", refreshDay);
    };
  }, []);

  const load = useCallback(async (saved = false) => {
    if (!sheets.spreadsheetId) return;
    const sequence = ++loadSequence.current;
    setLoading(true);
    setError("");
    try {
      const data = await cachedClientFetch(`sheet:${sheets.spreadsheetId}:goods-watch`, async () => {
        const response = await fetch(`/api/sheets/goods-watch?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`);
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "โหลดรายการติดตามงานไม่สำเร็จ");
        return payload as WorkBoard;
      });
      if (sequence !== loadSequence.current) return;
      setReloadNeeded(false);
      setBoard({
        items: data.items ?? [],
        checklist: data.checklist ?? [],
        events: data.events ?? [],
        statuses: data.statuses ?? [],
      });
    } catch (cause) {
      if (sequence !== loadSequence.current) return;
      setReloadNeeded(true);
      setError(saved ? "บันทึกสำเร็จแล้ว แต่โหลดข้อมูลล่าสุดไม่สำเร็จ กรุณาโหลดใหม่โดยไม่ต้องบันทึกซ้ำ"
        : cause instanceof Error ? cause.message : "โหลดรายการติดตามงานไม่สำเร็จ");
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [sheets.spreadsheetId]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load();
    });
    return () => {
      active = false;
      // Invalidate the newest in-flight request, not just the one started by this effect.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      loadSequence.current++;
    };
  }, [load]);

  useEffect(() => {
    if (!adding || !sheets.spreadsheetId) return;
    let cancel = false;
    void cachedClientFetch(`sheet:${sheets.spreadsheetId}:projects`, async () => {
      const response = await fetch(`/api/sheets/projects?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "โหลดโปรเจกต์ไม่สำเร็จ");
      return payload as { projects?: { title?: string }[] };
    }).then((data) => {
      if (!cancel) setProjects((data.projects ?? []).map((row) => row.title ?? "").filter(Boolean));
    }).catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [adding, sheets.spreadsheetId]);

  useEffect(() => {
    if (!adding || addMode !== "issued" || !sheets.spreadsheetId) return;
    let cancel = false;
    void cachedClientFetch(`sheet:${sheets.spreadsheetId}:issued-docs`, async () => {
      const response = await fetch(`/api/sheets/issued-docs?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "โหลดเอกสารที่ออกไม่สำเร็จ");
      return data as { documents?: IssuedOption[] };
    })
      .then((data) => {
        if (cancel) return;
        const options: IssuedOption[] = (data.documents ?? [])
          .map((row: { salesDocId?: string; kind?: string; number?: string; counterpartyName?: string; driveFileId?: string }) => ({
            salesDocId: row.salesDocId ?? "",
            kind: row.kind ?? "",
            number: row.number ?? "",
            counterpartyName: row.counterpartyName ?? "",
            driveFileId: row.driveFileId ?? "",
          }))
          .filter((row: IssuedOption) => row.salesDocId && row.number);
        setIssuedDocs(options);
      })
      .catch(() => {
        if (!cancel) setError("โหลดเอกสารที่ออกไม่สำเร็จ");
      });
    return () => {
      cancel = true;
    };
  }, [adding, addMode, sheets.spreadsheetId]);

  const kindFilterOptions = useMemo<GlassSelectOption[]>(() => [
    { value: "", label: "ทุกชนิด" },
    ...ISSUED_DOC_KINDS.map((kind) => ({ value: kind, label: issuedDocKindLabel(kind) })),
    { value: "manual", label: GOODS_WATCH_MANUAL_LABEL },
  ], []);

  const issuedKindsWithDocs = useMemo(
    () => {
      const kinds = new Set(issuedDocs.map((row) => row.kind));
      return ISSUED_DOC_KINDS.filter((kind) => kinds.has(kind));
    },
    [issuedDocs],
  );

  const issuedKindOptions = useMemo<GlassSelectOption[]>(
    () => issuedKindsWithDocs.map((kind) => ({ value: kind, label: issuedDocKindLabel(kind) })),
    [issuedKindsWithDocs],
  );

  const issuedDocSelectOptions = useMemo<GlassSelectOption[]>(
    () =>
      issuedDocs
        .filter((row) => row.kind === issuedKind)
        .map((row) => ({
          value: row.salesDocId,
          label: row.number,
          detail: row.counterpartyName || undefined,
        })),
    [issuedDocs, issuedKind],
  );

  useEffect(() => {
    if (addMode !== "issued") return;
    queueMicrotask(() => {
      if (issuedKindsWithDocs.length === 0) {
        if (issuedKind) setIssuedKind("");
        setIssuedId("");
        return;
      }
      if (issuedKind && !(issuedKindsWithDocs as readonly string[]).includes(issuedKind)) {
        setIssuedKind("");
        setIssuedId("");
        return;
      }
      if (!issuedKind) {
        setIssuedId("");
        return;
      }
      if (issuedId && !issuedDocSelectOptions.some((option) => option.value === issuedId)) {
        setIssuedId("");
      }
    });
  }, [addMode, issuedKind, issuedId, issuedKindsWithDocs, issuedDocSelectOptions]);

  const composeProjectOptions = useMemo<GlassSelectOption[]>(
    () => [
      ...(projects.length > 0 ? [{ value: "", label: "ไม่ผูกโปรเจกต์" }] : []),
      ...projects.map((title) => ({ value: title, label: title })),
    ],
    [projects],
  );

  const statusFilterOptions = useMemo<GlassSelectOption[]>(
    () => [
      { value: "", label: "ทุกสถานะ" },
      ...board.statuses.map((status) => ({ value: status.id, label: status.label })),
    ],
    [board.statuses],
  );

  const projectFilterOptions = useMemo<GlassSelectOption[]>(() => {
    const titles = [...new Set(board.items.map((item) => item.projectTitle).filter(Boolean))] as string[];
    return [{ value: "", label: "ทุกโปรเจกต์" }, ...titles.map((title) => ({ value: title, label: title }))];
  }, [board.items]);

  const filtersActive = Boolean(filterKind || filterStatus || filterProject);

  const visibleItems = useMemo(() => board.items.filter((item) => {
    if (filterKind === "manual" && item.source !== "manual") return false;
    if (filterKind && filterKind !== "manual" && (item.docKind || (item.source === "po" ? "po" : "")) !== filterKind) return false;
    if (filterStatus && item.statusId !== filterStatus) return false;
    if (filterProject && item.projectTitle !== filterProject) return false;
    return true;
  }), [board.items, filterKind, filterStatus, filterProject]);

  const overdue = useMemo(
    () => visibleItems.filter((item) => isWorkItemOverdue(item, board.checklist, board.statuses, today)),
    [visibleItems, board.checklist, board.statuses, today],
  );
  const dayEntries = useMemo(() => {
    const rows: { item: GoodsWatchItem; label: string }[] = [];
    for (const item of visibleItems) {
      if (item.followUpDate === selected) rows.push({ item, label: item.title });
      for (const check of board.checklist) {
        if (check.watchId === item.id && check.dueDate === selected) rows.push({ item, label: `${item.title} · ${check.title}` });
      }
    }
    return rows;
  }, [visibleItems, board.checklist, selected]);
  const counts = useMemo(() => {
    const dates = new Map<string, number>();
    for (const item of visibleItems) {
      for (const date of workItemDates(item, board.checklist)) dates.set(date, (dates.get(date) ?? 0) + 1);
    }
    return dates;
  }, [visibleItems, board.checklist]);
  const openItem = board.items.find((item) => item.id === openId) ?? null;
  const calendarReady = cursor.year > 0 && today !== "";
  const cells = calendarReady ? monthCells(cursor.year, cursor.month) : [];
  async function mutate(method: string, body: object): Promise<boolean> {
    if (saving.current || !sheets.spreadsheetId) return false;
    saving.current = true;
    const owner = ++loadSequence.current;
    setLoading(false);
    const payload = { spreadsheetId: sheets.spreadsheetId, ...body };
    const key = method === "POST" && "id" in payload
      ? JSON.stringify({ ...payload, id: undefined }) : "";
    if (key && "id" in payload && typeof payload.id === "string") {
      payload.id = retries.current.get(key) ?? payload.id;
      retries.current.set(key, String(payload.id));
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/sheets/goods-watch", {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "บันทึกไม่สำเร็จ");
      if (key) retries.current.delete(key);
      invalidateSpreadsheetClientCache(sheets.spreadsheetId);
      if (typeof window !== "undefined") window.dispatchEvent(new Event("lnw:goods-watch-updated"));
      if (owner !== loadSequence.current) return false;
      await load(true);
      return true;
    } catch (cause) {
      if (owner === loadSequence.current) setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ");
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function createItem() {
    if (!followUpDate) return;
    if (addMode === "manual") {
      if (!manualTitle.trim()) return;
      const ok = await mutate("POST", {
        id: crypto.randomUUID(),
        source: "manual",
        title: manualTitle.trim(),
        detail: manualDetail.trim(),
        followUpDate,
        projectTitle,
      });
      if (ok) {
        setManualTitle("");
        setManualDetail("");
        setAdding(false);
      }
      return;
    }
    if (addMode === "issued") {
      const doc = issuedDocs.find((row) => row.salesDocId === issuedId);
      if (!doc) return;
      const ok = await mutate("POST", {
        id: crypto.randomUUID(),
        source: doc.kind === "po" ? "po" : "issued",
        poRecordId: doc.kind === "po" ? doc.salesDocId : "",
        title: doc.number,
        supplierName: doc.counterpartyName,
        followUpDate,
        projectTitle,
        docKind: doc.kind,
        docId: doc.salesDocId,
        docNumber: doc.number,
        driveFileId: doc.driveFileId,
      });
      if (ok) {
        setIssuedKind("");
        setIssuedId("");
        setAdding(false);
      }
      return;
    }
  }

  async function openIssuedPreview(item: GoodsWatchItem) {
    let fileId = item.driveFileId;
    if (!fileId && sheets.spreadsheetId) {
      const payload = await cachedClientFetch(`sheet:${sheets.spreadsheetId}:issued-docs`, async () => {
        const response = await fetch(`/api/sheets/issued-docs?spreadsheetId=${encodeURIComponent(sheets.spreadsheetId)}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "โหลดเอกสารที่ออกไม่สำเร็จ");
        return data as { documents?: { salesDocId?: string; driveFileId?: string }[] };
      });
      const match = (payload.documents ?? []).find((row: { salesDocId?: string }) => row.salesDocId === item.docId);
      fileId = match?.driveFileId ?? "";
    }
    if (!fileId) {
      setError("ไม่พบไฟล์เอกสารสำหรับดูตัวอย่าง");
      return;
    }
    const response = await fetch(`/api/drive/download?fileId=${encodeURIComponent(fileId)}`);
    if (!response.ok) {
      setError("โหลดตัวอย่างเอกสารไม่สำเร็จ");
      return;
    }
    const bytes = await response.arrayBuffer();
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    setPreview({ url, bytes, name: `${item.docNumber || item.title}.pdf`, label: `ตัวอย่าง${kindLabel(item)} ${item.docNumber || item.title}` });
  }

  function shiftMonth(delta: number) {
    const date = new Date(cursor.year, cursor.month - 1 + delta, 1);
    setCursor({ year: date.getFullYear(), month: date.getMonth() + 1 });
  }

  function jumpToToday() {
    if (!today) return;
    const [year, month] = today.split("-").map(Number);
    setSelected(today);
    setCursor({ year, month });
  }

  if (!sheets.ready) {
    return (
      <div className="bento-home calendar-screen pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title="ติดตามงาน" icon={CalendarDays} />
        </BentoTile>
        <BentoTile span="bento-span-6">
          <p className="text-sm text-muted">กำลังโหลด…</p>
        </BentoTile>
      </div>
    );
  }

  if (!sheets.signedIn) {
    return (
      <div className="bento-home calendar-screen pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title="ติดตามงาน" icon={CalendarDays} />
        </BentoTile>
        <BentoTile span="bento-span-6">
          <EmptyState unframed title="เข้าสู่ระบบด้วย Google ก่อนดูรายการติดตามงาน" icon={UiIcons.signIn} />
        </BentoTile>
      </div>
    );
  }

  if (!sheets.spreadsheetId) {
    return (
      <div className="bento-home calendar-screen pb-6 md:pb-8">
        <BentoTile plain span="bento-span-6">
          <PageHeader title="ติดตามงาน" icon={CalendarDays} />
        </BentoTile>
        <BentoTile span="bento-span-6">
          <EmptyState unframed title="เชื่อมชีตก่อนบันทึกรายการติดตามงาน" icon={UiIcons.fileSpreadsheet} />
        </BentoTile>
      </div>
    );
  }

  const itemChecks = openItem ? board.checklist.filter((row) => row.watchId === openItem.id) : [];
  const itemEvents = openItem ? board.events.filter((row) => row.watchId === openItem.id) : [];

  return (
    <div className="bento-home calendar-screen pb-6 md:pb-8">
      <BentoTile plain span="bento-span-6">
        <PageHeader title="ติดตามงาน" icon={CalendarDays} />
      </BentoTile>

      <BentoTile span="bento-span-6" className="work-screen-hero">
        <div className="work-screen-primary-actions grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-3">
          <Button
            type="button"
            className={`work-compose-toggle-btn min-h-14 w-full rounded-2xl px-5 text-base${adding ? " work-compose-toggle-btn--open" : ""}`}
            aria-expanded={adding}
            aria-label={adding ? "ปิดฟอร์มรายการ" : "เพิ่มรายการติดตาม"}
            onClick={() => setAdding((open) => !open)}
          >
            <span className="work-compose-toggle-stack work-compose-toggle-icons" aria-hidden>
              <LucideGlyph icon={UiIcons.plus} size={22} className={adding ? "work-compose-toggle-layer is-out" : "work-compose-toggle-layer is-in"} />
              <LucideGlyph icon={UiIcons.close} size={22} className={adding ? "work-compose-toggle-layer is-in" : "work-compose-toggle-layer is-out"} />
            </span>
            <span className="work-compose-toggle-stack work-compose-toggle-copy" aria-hidden>
              <span className={adding ? "work-compose-toggle-layer is-out" : "work-compose-toggle-layer is-in"}>เพิ่มรายการติดตาม</span>
              <span className={adding ? "work-compose-toggle-layer is-in" : "work-compose-toggle-layer is-out"}>ปิดฟอร์มรายการ</span>
            </span>
          </Button>
          <Button
            type="button"
            variant="quiet"
            className="min-h-14 w-full rounded-2xl px-5 sm:w-auto"
            aria-expanded={editingStatus}
            onClick={() => {
              setStatusDraft(board.statuses);
              setEditingStatus((open) => !open);
            }}
          >
            <LucideGlyph icon={Settings2} size={20} />
            สถานะทีม
          </Button>
        </div>
        {editingStatus ? (
          <div className="work-status-editor mt-3 border-t border-[var(--line)] pt-3">
            <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="quiet"
                  className="min-h-10 rounded-xl px-3 text-sm"
                  onClick={() => setStatusDraft((rows) => [...rows, { id: crypto.randomUUID(), label: "", isDone: false, sort: rows.length + 1, tone: "neutral" }])}
                >
                  เพิ่มสถานะ
                </Button>
                <Button
                  type="button"
                  className="min-h-10 rounded-xl px-3 text-sm"
                  disabled={busy || statusDraft.some((row) => !row.label.trim())}
                  onClick={() => void mutate("POST", { action: "statuses", statuses: statusDraft.map((row) => ({ id: row.id, label: row.label.trim(), isDone: row.isDone, tone: row.tone })) }).then((ok) => { if (ok) setEditingStatus(false); })}
                >
                  บันทึก
                </Button>
              </div>
            </div>
            <ul className="work-status-card-grid mt-3" aria-label="สถานะทีม">
              {statusDraft.map((status, index) => (
                <li key={status.id} className={`work-status-card work-status-card--${status.tone}`}>
                  <TextInput
                    className={statusRowInputClass}
                    aria-label={`ชื่อสถานะ ${index + 1}`}
                    value={status.label}
                    onChange={(event) => setStatusDraft((rows) => rows.map((row) => row.id === status.id ? { ...row, label: event.target.value } : row))}
                  />
                  <div className="mt-auto flex items-center justify-between gap-1">
                    <div
                      className={`work-status-done-toggle ${status.isDone ? "work-status-done-toggle--on" : ""}`}
                    >
                      <span className="work-status-done-toggle__label">เสร็จ</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={status.isDone}
                        className={`work-status-done-switch ${status.isDone ? "work-status-done-switch--on" : ""} ${focusRing}`}
                        aria-label={`ถือว่าเสร็จ — ${status.label.trim() || `สถานะ ${index + 1}`}`}
                        onClick={() => setStatusDraft((rows) => rows.map((row) => (row.id === status.id ? { ...row, isDone: !row.isDone } : row)))}
                      >
                        <span className="work-status-done-switch__thumb" aria-hidden />
                      </button>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <WorkStatusTonePicker
                        tone={status.tone}
                        ariaName={status.label.trim() || `สถานะ ${index + 1}`}
                        onChange={(nextTone) => setStatusDraft((rows) => rows.map((row) => (row.id === status.id ? { ...row, tone: nextTone } : row)))}
                      />
                      <GlassHintIconButton
                        hint="ลบสถานะ"
                        ariaLabel={`ลบสถานะ ${status.label.trim() || index + 1}`}
                        className="!size-8 shrink-0 rounded-xl"
                        disabled={statusDraft.length <= 1}
                        onClick={() => setPending({
                          kind: "status",
                          id: status.id,
                          title: status.label.trim() || `สถานะ ${index + 1}`,
                        })}
                      >
                        <DeleteTrashGlyph size={16} />
                      </GlassHintIconButton>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </BentoTile>

      {error ? (
        <BentoTile span="bento-span-6">
          <p className="text-sm text-ink">{error}</p>
          {reloadNeeded ? (
            <Button type="button" disabled={loading || busy} onClick={() => void load()}>โหลดใหม่</Button>
          ) : null}
        </BentoTile>
      ) : null}

      {composeMounted ? (
      <div className="lnw-fold bento-span-6" data-open={composeOpen ? "true" : "false"}>
        <div className="lnw-fold-inner" inert={!composeOpen ? true : undefined}>
        <BentoTile span="bento-span-6" className="calendar-compose-panel">
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void createItem();
            }}
          >
            <SectionHead icon={UiIcons.plus} title="เพิ่มรายการติดตาม" />
            {!addMode ? (
              <div className="calendar-compose-mode-actions">
                <IconActionButton
                  emphasis
                  icon={UiIcons.linkIssuedDoc}
                  iconClassName="text-emerald"
                  label={GOODS_WATCH_LINK_ISSUED_LABEL}
                  className="home-bento-action-btn"
                  onClick={() => setAddMode("issued")}
                />
                <IconActionButton
                  emphasis
                  icon={UiIcons.pencilLine}
                  iconClassName="text-amber"
                  label={GOODS_WATCH_MANUAL_LABEL}
                  className="home-bento-action-btn"
                  onClick={() => setAddMode("manual")}
                />
              </div>
            ) : (
              <>
                <Button
                  type="button"
                  variant="quiet"
                  className="self-start"
                  onClick={() => {
                    setAddMode("");
                    setIssuedKind("");
                    setIssuedId("");
                    setManualTitle("");
                    setManualDetail("");
                  }}
                >
                  <LucideGlyph icon={UiIcons.chevronLeft} size={20} />
                  เลือกประเภทใหม่
                </Button>
                {addMode === "issued" ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="flex flex-col gap-1 text-sm text-ink">
                      <span>ชนิดเอกสาร</span>
                      <GlassSelect
                        value={issuedKind}
                        options={issuedKindOptions}
                        placeholder="เลือกชนิดเอกสาร"
                        emptyMenuMessage={COMPOSE_NO_ISSUED_DOCS_MSG}
                        aria-label="ชนิดเอกสาร"
                        menuMinWidth={240}
                        onChange={(kind) => {
                          setIssuedKind(kind);
                          setIssuedId("");
                        }}
                      />
                    </div>
                    <div className="flex flex-col gap-1 text-sm text-ink">
                      <span>เอกสาร</span>
                      <GlassSelect
                        value={issuedId}
                        options={issuedDocSelectOptions}
                        placeholder="เลือกเอกสาร"
                        emptyMenuMessage={
                          issuedKindsWithDocs.length === 0
                            ? COMPOSE_NO_ISSUED_DOCS_MSG
                            : !issuedKind
                              ? COMPOSE_PICK_ISSUED_KIND_FIRST_MSG
                              : COMPOSE_NO_ISSUED_IN_KIND_MSG
                        }
                        aria-label="เอกสาร"
                        menuMinWidth={280}
                        onChange={setIssuedId}
                      />
                    </div>
                  </div>
                ) : null}
                {addMode === "manual" ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-sm text-ink">
                      <span>ชื่องาน</span>
                      <TextInput className={composeFieldClass} value={manualTitle} onChange={(event) => setManualTitle(event.target.value)} />
                    </label>
                    <label className="flex flex-col gap-1 text-sm text-ink">
                      <span>รายละเอียด</span>
                      <TextInput className={composeFieldClass} value={manualDetail} onChange={(event) => setManualDetail(event.target.value)} />
                    </label>
                  </div>
                ) : null}
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-sm text-ink"><span>วันติดตาม</span><ThaiDateInput className="w-full" inputClassName={composeDateClass} value={followUpDate} onChange={(date) => date && setFollowUpDate(date)} /></label>
                  <div className="flex flex-col gap-1 text-sm text-ink">
                    <span>โปรเจกต์ (ไม่บังคับ)</span>
                    <GlassSelect
                      value={projectTitle}
                      options={composeProjectOptions}
                      placeholder="ไม่ผูกโปรเจกต์"
                      emptyMenuMessage={COMPOSE_NO_PROJECTS_MSG}
                      aria-label="โปรเจกต์"
                      menuMinWidth={220}
                      onChange={setProjectTitle}
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={
                      busy
                      || !followUpDate
                      || (addMode === "manual" ? !manualTitle.trim() : addMode === "issued" ? !issuedKind || !issuedId : true)
                    }
                  >
                    {busy ? "กำลังบันทึก…" : "บันทึก"}
                  </Button>
                </div>
              </>
            )}
          </form>
        </BentoTile>
        </div>
      </div>
      ) : null}

      <BentoTile span="bento-span-6" className="work-filter-panel">
        <SectionHead
          icon={Search}
          title="ตัวกรอง"
          hint={filtersActive ? "กำลังกรอง — เลือก «ทุก…» เพื่อล้าง" : undefined}
        />
        <div className="work-filter-fields mt-4 grid gap-3 sm:grid-cols-3">
          <div className={`work-filter-field ${filterKind ? "work-filter-field--active" : ""}`}>
            <span className="work-filter-field-label text-xs text-muted">ชนิด</span>
            <GlassSelect
              value={filterKind}
              options={kindFilterOptions}
              aria-label="กรองตามชนิด"
              menuMinWidth={240}
              onChange={setFilterKind}
            />
          </div>
          <div className={`work-filter-field ${filterStatus ? "work-filter-field--active" : ""}`}>
            <span className="work-filter-field-label text-xs text-muted">สถานะ</span>
            <GlassSelect
              value={filterStatus}
              options={statusFilterOptions}
              aria-label="กรองตามสถานะ"
              menuMinWidth={200}
              onChange={setFilterStatus}
            />
          </div>
          <div className={`work-filter-field ${filterProject ? "work-filter-field--active" : ""}`}>
            <span className="work-filter-field-label text-xs text-muted">โปรเจกต์</span>
            <GlassSelect
              value={filterProject}
              options={projectFilterOptions}
              aria-label="กรองตามโปรเจกต์"
              menuMinWidth={220}
              onChange={setFilterProject}
            />
          </div>
        </div>
      </BentoTile>

      {overdue.length > 0 ? (
        <BentoTile span="bento-span-6" className="calendar-overdue-panel">
          <SectionHead icon={ClockAlert} title={`เกินกำหนด ${overdue.length} รายการ`} hint="เปิดรายการเพื่อเลื่อนวันหรืออัปเดตสถานะ" />
          <ul className={operateRecordListClass}>
            {overdue.map((item) => (
              <li key={item.id}>
                <button type="button" className={`flex w-full min-h-11 items-center py-2 text-left text-ink ${focusRing}`} onClick={() => setOpenId(item.id)}>
                  {item.title}
                  <span className="ml-2 text-sm text-[var(--amber-ink)]">เกินกำหนด</span>
                </button>
              </li>
            ))}
          </ul>
        </BentoTile>
      ) : null}

      <BentoTile span="bento-span-3" className="goods-watch-calendar">
        <header className="calendar-month-toolbar flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg text-ink">
            {calendarReady ? `${MONTHS[cursor.month - 1]} ${cursor.year + 543}` : "กำลังโหลด"}
          </h2>
          <GlassHintIconButton hint="วันนี้" ariaLabel="ไปวันนี้" disabled={!calendarReady || !today} onClick={jumpToToday}>
            <LucideGlyph icon={UiIcons.rotateCcw} size={20} />
          </GlassHintIconButton>
          <GlassHintIconButton hint="เดือนก่อน" ariaLabel="เดือนก่อน" disabled={!calendarReady} onClick={() => shiftMonth(-1)}>
            <LucideGlyph icon={UiIcons.chevronLeft} size={20} />
          </GlassHintIconButton>
          <GlassHintIconButton hint="เดือนถัดไป" ariaLabel="เดือนถัดไป" disabled={!calendarReady} onClick={() => shiftMonth(1)}>
            <LucideGlyph icon={UiIcons.chevron} size={20} />
          </GlassHintIconButton>
        </header>
        <ul className="calendar-legend mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <li className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-emerald" aria-hidden />
            มีรายการติดตาม
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-[var(--color-destructive)]" aria-hidden />
            วันที่เกินกำหนด
          </li>
        </ul>
        <div className="goods-watch-calendar-grid mt-3">
          <div className="calendar-weekdays grid grid-cols-7 pb-2 text-center text-sm text-muted">
            {WEEKDAYS.map((label) => (
              <div key={label}>{label}</div>
            ))}
          </div>
          <div className="calendar-month-grid grid grid-cols-7 gap-y-1 tabular-nums">
            {cells.map((day, index) => {
              if (!day) return <div key={`pad-${index}`} className="calendar-day-pad" aria-hidden />;
              const iso = isoDate(cursor.year, cursor.month, day);
              const active = iso === selected;
              const count = counts.get(iso) ?? 0;
              const overdueDay = count > 0 && isOverdue(iso, today);
              return (
                <button
                  key={iso}
                  type="button"
                  aria-current={iso === today ? "date" : undefined}
                  aria-pressed={active}
                  aria-label={`${formatDisplayDate(iso)} · ${count} รายการ`}
                  className={`calendar-day-btn glass-btn min-h-11 min-w-0 text-ink ${focusRing}`}
                  onClick={() => setSelected(iso)}
                >
                  <span
                    className={`calendar-day-disk glass-btn-label relative inline-flex size-10 items-center justify-center rounded-full ${
                      active ? "calendar-day-disk--active" : ""
                    } ${iso === today ? "calendar-day-disk--today" : ""}`}
                  >
                    {day}
                    {count > 0 ? (
                      <span aria-hidden className="calendar-day-dots absolute bottom-1 flex gap-0.5">
                        {Array.from({ length: Math.min(count, 3) }, (_, dot) => (
                          <span
                            key={dot}
                            className={`size-1 rounded-full ${overdueDay ? "bg-[var(--color-destructive)]" : "bg-emerald"}`}
                          />
                        ))}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </BentoTile>

      <BentoTile span="bento-span-3" className="calendar-day-panel">
        {openItem ? (
          <WorkDetail
            item={openItem}
            statuses={board.statuses}
            checks={itemChecks}
            events={itemEvents}
            busy={busy}
            checkTitle={checkTitle}
            checkDate={checkDate}
            eventNote={eventNote}
            eventDate={eventDate}
            onClose={() => setOpenId("")}
            onPatch={(body) => void mutate("PATCH", { watchId: openItem.id, ...body })}
            onDelete={() => setPending({ kind: "item", id: openItem.id, title: openItem.title })}
            onPreview={() => void openIssuedPreview(openItem)}
            onCheckTitle={setCheckTitle}
            onCheckDate={setCheckDate}
            onAddCheck={() => {
              if (!checkTitle.trim() || !checkDate) return;
              void mutate("POST", { action: "checklist", id: crypto.randomUUID(), watchId: openItem.id, title: checkTitle.trim(), dueDate: checkDate }).then((ok) => { if (ok) setCheckTitle(""); });
            }}
            onToggleCheck={(row) => void mutate("PATCH", { checklistId: row.id, done: !row.done })}
            onDeleteCheck={(row) => setPending({ kind: "check", id: row.id, title: row.title })}
            onEventNote={setEventNote}
            onEventDate={setEventDate}
            onAddEvent={() => {
              if (!eventNote.trim() || !eventDate) return;
              void mutate("POST", { action: "event", id: crypto.randomUUID(), watchId: openItem.id, eventDate, note: eventNote.trim() }).then((ok) => { if (ok) setEventNote(""); });
            }}
          />
        ) : (
          <>
            <SectionHead
              icon={CalendarCheck}
              title={selected ? `${selected === today ? "วันนี้ · " : ""}${formatDisplayDate(selected)}` : "เลือกวันจากปฏิทิน"}
              hint={!loading && dayEntries.length > 0 ? `${dayEntries.length} รายการ` : undefined}
            />
            {loading ? <p className="text-sm text-muted">กำลังโหลด…</p> : null}
            {!loading && dayEntries.length === 0 ? (
              <EmptyState unframed title="ไม่มีรายการติดตาม" align="start" showIcon={false} />
            ) : null}
            <ul className={operateRecordListClass}>
              {dayEntries.map((entry, index) => (
                <li key={`${entry.item.id}-${entry.label}-${index}`}>
                  <button type="button" className={`flex w-full min-h-11 flex-col items-start py-2 text-left ${focusRing}`} onClick={() => setOpenId(entry.item.id)}>
                    <span className="text-ink">{entry.label}</span>
                    <span className="text-sm text-ink/70">
                      {kindLabel(entry.item)}
                      {entry.item.supplierName ? ` · ${entry.item.supplierName}` : ""}
                      {entry.item.docMissing ? " · เอกสารถูกถอนแล้ว" : ""}
                      {isWorkItemDone(entry.item, board.checklist, board.statuses) ? " · เสร็จแล้ว" : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </BentoTile>

      {preview ? (
        <DocumentLightbox
          open
          url={preview.url}
          fileName={preview.name}
          image={false}
          pdf
          pdfBytes={preview.bytes}
          startPage={1}
          ariaLabel={preview.label}
          onClose={() => {
            URL.revokeObjectURL(preview.url);
            setPreview(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={pending != null}
        onDismiss={() => setPending(null)}
        title={
          pending?.kind === "status"
            ? `ลบสถานะ ${pending.title}?`
            : pending?.kind === "check"
              ? `ลบงานย่อย ${pending.title}?`
              : `ลบ ${pending?.title ?? ""}?`
        }
        description={
          pending?.kind === "status"
            ? (() => {
                const used = board.items.filter((item) => item.statusId === pending.id).length;
                if (used > 0) {
                  return `มีรายการติดตาม ${used} รายการใช้สถานะนี้ — หลังกดบันทึกควรเปลี่ยนสถานะของรายการนั้น`;
                }
                return "สถานะจะหายจากชีตหลังกดบันทึก";
              })()
            : pending?.kind === "check"
              ? "งานย่อยจะหายจากรายการติดตาม"
              : "รายการติดตามจะหายจากปฏิทิน เอกสารต้นทางไม่เปลี่ยน"
        }
        confirmLabel={busy ? "กำลังดำเนินการ…" : "ลบ"}
        tone="danger"
        pending={busy}
        onConfirm={() => {
          if (!pending) return;
          const current = pending;
          setPending(null);
          if (current.kind === "status") {
            setStatusDraft((rows) => rows.filter((row) => row.id !== current.id));
            return;
          }
          void mutate("DELETE", current.kind === "check" ? { checklistId: current.id } : { watchId: current.id }).then((ok) => {
            if (ok && current.kind === "item") setOpenId("");
          });
        }}
      />
    </div>
  );
}

function WorkDetail({
  item,
  statuses,
  checks,
  events,
  busy,
  checkTitle,
  checkDate,
  eventNote,
  eventDate,
  onClose,
  onPatch,
  onDelete,
  onPreview,
  onCheckTitle,
  onCheckDate,
  onAddCheck,
  onToggleCheck,
  onDeleteCheck,
  onEventNote,
  onEventDate,
  onAddEvent,
}: {
  item: GoodsWatchItem;
  statuses: WorkStatus[];
  checks: WorkChecklistItem[];
  events: WorkEvent[];
  busy: boolean;
  checkTitle: string;
  checkDate: string;
  eventNote: string;
  eventDate: string;
  onClose: () => void;
  onPatch: (body: object) => void;
  onDelete: () => void;
  onPreview: () => void;
  onCheckTitle: (value: string) => void;
  onCheckDate: (value: string) => void;
  onAddCheck: () => void;
  onToggleCheck: (row: WorkChecklistItem) => void;
  onDeleteCheck: (row: WorkChecklistItem) => void;
  onEventNote: (value: string) => void;
  onEventDate: (value: string) => void;
  onAddEvent: () => void;
}) {
  const statusSelectOptions = useMemo<GlassSelectOption[]>(
    () => statuses.map((status) => ({ value: status.id, label: status.label })),
    [statuses],
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <SectionHead icon={CalendarCheck} title={item.title} hint={kindLabel(item)} />
        <GlassHintIconButton hint="ปิดแผง" ariaLabel="ปิดแผงติดตาม" onClick={onClose}>
          <LucideGlyph icon={UiIcons.close} size={20} />
        </GlassHintIconButton>
      </div>
      {item.docMissing ? <p className="text-sm text-[var(--amber-ink)]">เอกสารถูกถอนแล้ว การ์ดนี้ยังติดตามต่อได้</p> : null}
      {item.supplierName ? <p className="text-sm text-muted">{item.supplierName}</p> : null}
      {item.detail ? <p className="text-sm text-muted">{item.detail}</p> : null}
      <div className="flex flex-col gap-1 text-sm text-ink">
        <span>สถานะ</span>
        <GlassSelect
          value={item.statusId}
          options={statusSelectOptions}
          disabled={busy}
          aria-label="สถานะรายการ"
          menuMinWidth={200}
          onChange={(statusId) => onPatch({ statusId })}
        />
      </div>
      <label className="flex flex-col gap-1 text-sm text-ink">
        <span>วันติดตามหลัก</span>
        <ThaiDateInput className="w-full" inputClassName={composeDateClass} value={item.followUpDate} onChange={(date) => date && onPatch({ followUpDate: date })} />
      </label>
      {item.source !== "manual" && item.source !== "captured" && !item.docMissing ? (
        <Button type="button" variant="quiet" onClick={onPreview}>ดูเอกสาร</Button>
      ) : null}
      <div>
        <p className="text-sm text-ink">งานย่อย</p>
        <ul className={operateRecordListClass}>
          {checks.map((row) => (
            <li key={row.id} className="flex items-center gap-2 py-2">
              <input type="checkbox" checked={row.done} disabled={busy} onChange={() => onToggleCheck(row)} aria-label={row.title} />
              <span className="min-w-0 flex-1 text-sm text-ink">{row.title}{row.dueDate ? ` · ${formatDisplayDate(row.dueDate)}` : ""}</span>
              <GlassHintIconButton hint="ลบ" ariaLabel={`ลบ ${row.title}`} disabled={busy} onClick={() => onDeleteCheck(row)}>
                <DeleteTrashGlyph size={18} />
              </GlassHintIconButton>
            </li>
          ))}
        </ul>
        <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_8rem_auto]">
          <TextInput className={composeFieldClass} aria-label="ชื่องานย่อย" placeholder="ชื่องานย่อย" value={checkTitle} onChange={(event) => onCheckTitle(event.target.value)} />
          <ThaiDateInput className="w-full" inputClassName={composeDateClass} value={checkDate} onChange={(date) => date && onCheckDate(date)} />
          <Button type="button" disabled={busy || !checkTitle.trim()} onClick={onAddCheck}>เพิ่ม</Button>
        </div>
      </div>
      <div>
        <p className="text-sm text-ink">บันทึกความคืบหน้า</p>
        <ul className="mt-1 space-y-1 text-sm text-muted">
          {events.map((event) => (
            <li key={event.id}>{event.eventDate ? formatDisplayDate(event.eventDate) : ""} · {event.note}{event.createdBy ? ` · ${event.createdBy}` : ""}</li>
          ))}
        </ul>
        <div className="mt-2 grid gap-2 sm:grid-cols-[8rem_1fr_auto]">
          <ThaiDateInput className="w-full" inputClassName={composeDateClass} value={eventDate} onChange={(date) => date && onEventDate(date)} />
          <TextInput className={composeFieldClass} aria-label="ข้อความความคืบหน้า" placeholder="เช่น รับของแล้วบางส่วน" value={eventNote} onChange={(event) => onEventNote(event.target.value)} />
          <Button type="button" disabled={busy || !eventNote.trim()} onClick={onAddEvent}>บันทึก</Button>
        </div>
      </div>
      <Button type="button" variant="quiet" disabled={busy} onClick={onDelete}>ลบรายการติดตาม</Button>
    </div>
  );
}
