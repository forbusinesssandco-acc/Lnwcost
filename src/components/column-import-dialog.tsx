"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { GlassHint, GlassHintTruncated } from "@/components/glass-hint";
import { DeleteTrashGlyph, LucideGlyph, UiIcons } from "@/components/icons";
import { GlassSelect } from "@/components/glass-select";
import { Button, Field, SectionHead, TextInput, focusRing } from "@/components/ui";
import {
  ALL_MAPPABLE_FIELDS,
  mappedFieldIndexes,
  mappingReady,
  sectionOfField,
  type ColumnPair,
  type HeaderGroup,
} from "@/lib/import/column-map";
import { HomeImportProgress } from "@/components/home-import-progress";
import { selectedFiles } from "@/lib/capture-file-picker";
import type { CaptureBatchProgress } from "@/lib/capture-ingest";
import { IMPORT_FILE_MAX } from "@/lib/import/limits";
import { SyncTargetSummary } from "@/components/sync-target-summary";
import { driveFolderTitle, linkedSheetTitle } from "@/lib/sync-target-labels";
import { parseSpreadsheetId } from "@/lib/sheets/spreadsheet-id";
import { defaultSheetBase } from "@/lib/sheet-title";
import type { LinkedSheet } from "@/lib/linked-sheets";
import { headerLabelTh, IMPORT_SECTION_LABEL_TH } from "@/constants/sheet-labels";
import { isAiConsentOn, type AiConsent } from "@/types/procurement";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";

type Step = "source" | "map" | "done";
type SourceKind = "sheet" | "xlsx" | "pdf" | "image";

type PreviewResponse = {
  sourceKind: SourceKind;
  sourceLabel: string;
  spreadsheetId?: string;
  groups: HeaderGroup[];
  usedAi: boolean;
  usedVision: boolean;
  note?: string;
  error?: string;
};

function fieldLabel(field: string): string {
  return headerLabelTh(field);
}

function acceptForKind(kind: SourceKind): string {
  if (kind === "xlsx") return ".xlsx,.xls,.xlsm,.xlsb";
  if (kind === "pdf") return "application/pdf,.pdf";
  if (kind === "image") return "image/*";
  return "";
}

function importFileKey(item: File): string {
  return `${item.name}:${item.size}:${item.lastModified}`;
}

function importDelay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stepCaption(step: Step): string {
  if (step === "source") return "เลือกต้นทางและชีตปลายทาง ต้นทางไม่ถูกแก้ไข";
  if (step === "map") return "ยืนยันว่าหัวคอลัมน์ตรงฟิลด์ของแอป";
  if (step === "done") return "บันทึกลง Google Sheet แล้ว";
  return "";
}

function ImportStepRail({ step, sheetFlow }: { step: Step; sheetFlow: boolean }) {
  const items = sheetFlow
    ? (["ต้นทาง", "จับคู่", "เสร็จ"] as const)
    : (["ต้นทาง", "เสร็จ"] as const);
  const activeIndex =
    step === "source" ? 0 : step === "map" ? 1 : items.length - 1;
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" aria-label="ขั้นตอนนำเข้า">
      {items.map((label, index) => {
        const current = index === activeIndex;
        const done = index < activeIndex;
        return (
          <li key={label} className="flex items-center gap-2">
            {index > 0 ? <span className="text-muted" aria-hidden>›</span> : null}
            <span
              className={
                current ? "text-ink" : done ? "text-[var(--ok)]" : "text-muted"
              }
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Same edge as glass-chip inputs. Selected keeps a green tint. */
function choiceBtnClass(selected: boolean, disabled = false): string {
  const base = `glass-chip min-h-11 rounded-xl px-3 text-sm text-ink touch-manipulation ${focusRing}`;
  if (disabled) return `${base} cursor-not-allowed opacity-70`;
  if (selected) {
    return `${base} !border-[var(--emerald)] !bg-[var(--tone-positive-bg)] shadow-[0_1px_2px_rgba(58,82,120,0.08)]`;
  }
  return base;
}

export function ColumnImportDialog({
  open,
  onDismiss,
  consent,
  linkedSheets,
  activeSpreadsheetId,
  onImported,
}: {
  open: boolean;
  onDismiss: () => void;
  consent: AiConsent;
  linkedSheets: LinkedSheet[];
  activeSpreadsheetId: string;
  onImported: (result: { spreadsheetId: string; title: string; written: number; skipped: number }) => void;
}) {
  const titleId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const importPercentRef = useRef(0);
  const importAbortRef = useRef<AbortController | null>(null);
  const importCancellingRef = useRef(false);
  const [step, setStep] = useState<Step>("source");
  const [kind, setKind] = useState<SourceKind>("sheet");
  const [sheetInput, setSheetInput] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [groupIndex, setGroupIndex] = useState(0);
  const [groupPairs, setGroupPairs] = useState<ColumnPair[][]>([]);
  const [showSure, setShowSure] = useState(false);
  const [destMode, setDestMode] = useState<"new" | "merge">("new");
  const [destTitle, setDestTitle] = useState("");
  const [destSpreadsheetId, setDestSpreadsheetId] = useState(activeSpreadsheetId);
  const [schemaIds, setSchemaIds] = useState<string[] | null>(null);
  const [resultNote, setResultNote] = useState("");
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [fileRemoveKey, setFileRemoveKey] = useState<string | null>(null);
  const [importProgress, setImportProgress] = useState<CaptureBatchProgress | null>(null);
  const importSmooth = useSmoothPercent();

  useEffect(() => {
    if (!importProgress) {
      importSmooth.clear();
      return;
    }
    importSmooth.aim(importProgress.percent, importProgress.creepCap ?? null);
  }, [importProgress, importSmooth]);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setStep("source");
      setKind("sheet");
      setSheetInput("");
      setFiles([]);
      setPending(false);
      setError("");
      setPreview(null);
      setGroupIndex(0);
      setGroupPairs([]);
      setShowSure(false);
      setDestMode(linkedSheets.length > 0 ? "merge" : "new");
      setDestTitle("");
      setDestSpreadsheetId(activeSpreadsheetId || linkedSheets[0]?.id || "");
      setSchemaIds(linkedSheets.length > 0 ? null : []);
      setResultNote("");
      setDuplicateOpen(false);
      setImportProgress(null);
      importPercentRef.current = 0;
      importAbortRef.current = null;
      importCancellingRef.current = false;
    });
  }, [open, activeSpreadsheetId, linkedSheets]);

  useEffect(() => {
    if (!open || linkedSheets.length === 0) return;
    let cancelled = false;
    void fetch("/api/sheets/schema", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: linkedSheets.map((sheet) => sheet.id) }),
    })
      .then(async (response) => {
        const data = (await response.json()) as { ids?: string[] };
        if (!cancelled) setSchemaIds(response.ok && data.ids ? data.ids : []);
      })
      .catch(() => {
        if (!cancelled) setSchemaIds([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, linkedSheets]);

  const currentPairs = useMemo(() => groupPairs[groupIndex] ?? [], [groupIndex, groupPairs]);
  const unsurePairs = currentPairs.filter((pair) => pair.confidence !== "sure" && pair.sourceHeader.trim());
  const surePairs = currentPairs.filter((pair) => pair.confidence === "sure");
  const canImportGroup = mappingReady(currentPairs);
  const anyGroupReady = groupPairs.some((pairs) => mappingReady(pairs));
  const hasFiles = files.length > 0;
  const sheetIdParsed = parseSpreadsheetId(sheetInput);
  const hasSheetLink = Boolean(sheetIdParsed);
  const importInputReady = kind === "sheet" ? hasSheetLink : hasFiles;
  const importBlockedByAi = kind === "image" && !isAiConsentOn(consent);
  const compatibleSheets = linkedSheets.filter((sheet) => schemaIds?.includes(sheet.id));
  const mergeDestDisabled = schemaIds === null || compatibleSheets.length === 0;
  const destMergeActive = destMode === "merge" && !mergeDestDisabled;
  const destReady = !destMergeActive || Boolean(destSpreadsheetId.trim());
  const destNewSelected = !destMergeActive;
  const sourceProceedReady =
    kind === "sheet"
      ? hasSheetLink && !importBlockedByAi && !pending
      : importInputReady && destReady && !importBlockedByAi && !pending;

  useEffect(() => {
    if (schemaIds === null) return;
    queueMicrotask(() => {
      if (compatibleSheets.length === 0) {
        setDestMode("new");
        return;
      }
      if (!compatibleSheets.some((sheet) => sheet.id === destSpreadsheetId)) {
        setDestSpreadsheetId(compatibleSheets[0]?.id ?? "");
      }
    });
  }, [schemaIds, compatibleSheets, destSpreadsheetId]);

  function openFilePicker(accept: string) {
    const input = fileRef.current;
    if (!input) return;
    input.accept = accept;
    input.click();
  }

  function pickSourceKind(value: SourceKind) {
    const changed = value !== kind;
    setKind(value);
    if (changed) setFiles([]);
    setError("");
    if (value === "sheet") return;
    openFilePicker(acceptForKind(value));
  }

  function removeFile(key: string) {
    setFiles((prev) => prev.filter((item) => importFileKey(item) !== key));
    setError("");
  }

  const fieldOptions = useMemo(() => {
    const used = new Set(currentPairs.map((pair) => pair.field).filter(Boolean));
    return ALL_MAPPABLE_FIELDS.map((field) => ({
      field,
      label: `${IMPORT_SECTION_LABEL_TH[sectionOfField(field) ?? "quotes_and_bills"]} · ${fieldLabel(field)}`,
      disabled: used.has(field),
    }));
  }, [currentPairs]);

  function setPairField(sourceIndex: number, field: string) {
    setGroupPairs((prev) =>
      prev.map((pairs, index) => {
        if (index !== groupIndex) return pairs;
        const nextField = field || null;
        return pairs.map((pair) => {
          if (pair.sourceIndex !== sourceIndex) {
            if (nextField && pair.field === nextField) {
              return { ...pair, field: null, section: null, confidence: pair.sourceHeader.trim() ? "unsure" : "none" };
            }
            return pair;
          }
          return {
            ...pair,
            field: nextField,
            section: nextField ? sectionOfField(nextField) : null,
            confidence: nextField ? (pair.confidence === "sure" ? "sure" : "unsure") : "unsure",
          };
        });
      }),
    );
  }

  async function connectAppSheet() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/sheets/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: sheetInput.trim() }),
      });
      const data = (await response.json()) as {
        error?: string;
        spreadsheetId?: string;
        title?: string;
      };
      if (!response.ok || !data.spreadsheetId) {
        setError(data.error ?? "เชื่อมชีตไม่สำเร็จ");
        return;
      }
      onImported({
        spreadsheetId: data.spreadsheetId,
        title: data.title?.trim() || "ชีต",
        written: 0,
        skipped: 0,
      });
      onDismiss();
    } catch {
      setError("เชื่อมชีตไม่สำเร็จ");
    } finally {
      setPending(false);
    }
  }

  async function previewSheet() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/import/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "sheet", input: sheetInput.trim(), allowAi: isAiConsentOn(consent) }),
      });
      const data = (await response.json()) as PreviewResponse;
      if (!response.ok || !data.groups?.length) {
        setError(data.error ?? "อ่านหัวคอลัมน์ไม่สำเร็จ");
        return;
      }
      setPreview(data);
      setGroupPairs(data.groups.map((group) => group.pairs));
      setGroupIndex(0);
      setShowSure(false);
      setStep("map");
    } catch {
      setError("อ่านหัวคอลัมน์ไม่สำเร็จ");
    } finally {
      setPending(false);
    }
  }

  type FullImportResponse = {
    error?: string;
    spreadsheetId?: string;
    title?: string;
    written?: number;
    skipped?: number;
    duplicate?: boolean;
    savedNames?: string[];
    blocked?: string[];
  };

  function buildImportForm(file: File | null, spreadsheetId?: string): FormData {
    const form = new FormData();
    form.set("kind", kind);
    const dest = spreadsheetId ? "merge" : destMode === "merge" && compatibleSheets.length > 0 ? "merge" : "new";
    form.set("destMode", dest);
    const importTitleBase = defaultSheetBase();
    form.set(
      "destTitle",
      destTitle.trim() || (kind === "sheet" ? importTitleBase : file?.name || files[0]?.name || importTitleBase),
    );
    form.set("sourceLabel", kind === "sheet" ? sheetInput : file?.name || files[0]?.name || "");
    form.set("knownTitles", JSON.stringify(linkedSheets.map((sheet) => sheet.title)));
    const targetId = spreadsheetId ?? (destMode === "merge" ? destSpreadsheetId : "");
    if (targetId) form.set("destSpreadsheetId", targetId);
    if (kind === "sheet") {
      form.set("input", sheetInput.trim());
      const mappings = (preview?.groups ?? []).map((group, index) => ({
        pageTitles: group.pages.map((page) => page.title),
        fields: mappedFieldIndexes(groupPairs[index] ?? []),
      }));
      form.set("mappings", JSON.stringify(mappings));
    }
    if (file) form.append("file", file);
    return form;
  }

  function publishImportProgress(update: CaptureBatchProgress) {
    importPercentRef.current = update.percent;
    setImportProgress(update);
  }

  function setMergeProgress(
    index: number,
    total: number,
    fileName: string,
    status: "processing" | "done",
    slicePercent: number,
    step: string,
  ) {
    const percent =
      status === "processing"
        ? Math.min(99, Math.round(slicePercent))
        : Math.min(100, Math.round(slicePercent));
    publishImportProgress({ index, total, percent, fileName, status, step });
  }

  async function withImportCreep<T>(cap: number, work: () => Promise<T>): Promise<T> {
    setImportProgress((prev) => (prev ? { ...prev, creepCap: cap } : prev));
    try {
      return await work();
    } finally {
      setImportProgress((prev) => (prev ? { ...prev, creepCap: undefined } : prev));
    }
  }

  async function finishImportProgress(fileName: string, index: number, total: number) {
    setImportProgress((prev) =>
      prev
        ? { ...prev, fileName, index, total, status: "processing", percent: 100, creepCap: undefined }
        : prev,
    );
    importPercentRef.current = 100;
    await importDelay(640);
    setImportProgress(null);
    importPercentRef.current = 0;
  }

  function clearImportProgress() {
    setImportProgress(null);
    importPercentRef.current = 0;
  }

  function cancelImportProgress() {
    if (!pending || !importProgress || importProgress.status !== "processing" || importCancellingRef.current) return;
    importCancellingRef.current = true;
    importAbortRef.current?.abort();
    setImportProgress((prev) =>
      prev ? { ...prev, status: "cancelling", step: "กำลังยกเลิก", creepCap: undefined } : prev,
    );
  }

  function handleImportReverseComplete() {
    importCancellingRef.current = false;
    importAbortRef.current = null;
    clearImportProgress();
    setPending(false);
  }

  async function postImport(
    form: FormData,
    signal?: AbortSignal,
  ): Promise<FullImportResponse & { ok: boolean; status: number }> {
    const response = await fetch("/api/import/full", { method: "POST", body: form, signal });
    const data = (await response.json()) as FullImportResponse;
    return { ...data, ok: response.ok, status: response.status };
  }

  async function runImport() {
    setPending(true);
    setError("");
    importAbortRef.current = new AbortController();
    const signal = importAbortRef.current.signal;
    importCancellingRef.current = false;
    try {
      let spreadsheetId = destMode === "merge" ? destSpreadsheetId : "";
      let sheetTitle = destTitle;
      let written = 0;
      let skipped = 0;
      const savedNames = new Set<string>();

      let progressFileName = kind === "sheet" ? "ชีตต้นทาง" : files[0]?.name ?? "";
      let progressIndex = 0;
      let progressTotal = kind === "sheet" ? 1 : files.length;

      if (kind === "sheet") {
        setMergeProgress(0, 1, "ชีตต้นทาง", "processing", 2, "อ่านชีตต้นทาง");
        const data = await withImportCreep(94, () => postImport(buildImportForm(null), signal));
        if (signal.aborted) return;
        if (!data.ok || !data.spreadsheetId) {
          setError(data.error ?? data.blocked?.[0] ?? "นำเข้าไม่สำเร็จ");
          clearImportProgress();
          return;
        }
        spreadsheetId = data.spreadsheetId;
        sheetTitle = data.title ?? sheetTitle;
        written = data.written ?? 0;
        skipped = data.skipped ?? 0;
        setMergeProgress(0, 1, "ชีตต้นทาง", "done", 96, "บันทึกลงชีตแล้ว");
        if (data.duplicate) {
          await finishImportProgress("ชีตต้นทาง", 0, 1);
          setDuplicateOpen(true);
          return;
        }
      } else {
        const total = files.length;
        progressTotal = total;
        for (let index = 0; index < files.length; index++) {
          if (signal.aborted) return;
          const file = files[index]!;
          progressFileName = file.name;
          progressIndex = index;
          const sliceStart = (index / total) * 82;
          const sliceEnd = ((index + 1) / total) * 82;
          const creepCap = Math.max(sliceStart + 6, sliceEnd - 3);
          setMergeProgress(index, total, file.name, "processing", Math.max(2, sliceStart + 1), "วิเคราะห์ไฟล์และบันทึกชีต");
          const data = await withImportCreep(creepCap, () =>
            postImport(buildImportForm(file, spreadsheetId || undefined), signal),
          );
          if (signal.aborted) return;
          if (!data.ok || !data.spreadsheetId) {
            setError(data.error ?? data.blocked?.[0] ?? "นำเข้าไม่สำเร็จ");
            setImportProgress((prev) => (prev ? { ...prev, status: "error", creepCap: undefined } : prev));
            return;
          }
          spreadsheetId = data.spreadsheetId;
          sheetTitle = data.title ?? sheetTitle;
          written += data.written ?? 0;
          skipped += data.skipped ?? 0;
          for (const name of data.savedNames ?? []) savedNames.add(name);
          setMergeProgress(index, total, file.name, "done", sliceEnd, "บันทึกชีตแล้ว");
        }
        if (written === 0 && skipped > 0) {
          await finishImportProgress(progressFileName, progressIndex, progressTotal);
          setDuplicateOpen(true);
          return;
        }
      }

      const driveQueue = files.filter((item) => savedNames.has(item.name) && item.size <= 4 * 1024 * 1024);
      for (let index = 0; index < driveQueue.length; index++) {
        if (signal.aborted) return;
        const file = driveQueue[index]!;
        progressFileName = file.name;
        progressIndex = index;
        progressTotal = Math.max(driveQueue.length, 1);
        const sliceStart = 84 + (index / Math.max(driveQueue.length, 1)) * 10;
        const sliceEnd = 84 + ((index + 1) / Math.max(driveQueue.length, 1)) * 14;
        setMergeProgress(index, progressTotal, file.name, "processing", sliceStart, "อัปโหลดลง Drive");
        await withImportCreep(Math.min(98, sliceEnd - 1), async () => {
          const upload = new FormData();
          upload.set("file", file);
          await fetch("/api/drive/upload", { method: "POST", body: upload, signal });
        });
        if (signal.aborted) return;
        setMergeProgress(index, progressTotal, file.name, "done", Math.min(99, sliceEnd), "เก็บไฟล์ใน Drive แล้ว");
      }

      await finishImportProgress(progressFileName, progressIndex, progressTotal);

      setResultNote(`บันทึก ${written} รายการ ข้ามซ้ำ ${skipped} รายการ`);
      setStep("done");
      onImported({
        spreadsheetId,
        title: sheetTitle,
        written,
        skipped,
      });
    } catch {
      if (signal.aborted) return;
      setError("นำเข้าไม่สำเร็จ");
      setImportProgress((prev) => (prev ? { ...prev, status: "error" } : prev));
      clearImportProgress();
    } finally {
      if (!importCancellingRef.current) {
        setPending(false);
        importAbortRef.current = null;
      }
    }
  }

  const importProgressLead = destMode === "merge" && linkedSheets.length > 0 ? "กำลังรวมข้อมูล" : "กำลังนำเข้า";

  return (
    <>
    <DismissibleOverlay
      open={open}
      onDismiss={() => {
        if (!pending) onDismiss();
      }}
      contentClassName="mx-auto w-full max-w-[min(28rem,calc(100%-0.5rem))]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="column-import-dialog glass-card flex h-fit w-full max-h-[min(88dvh,40rem)] flex-col overflow-hidden rounded-3xl max-md:max-h-[min(calc(100dvh-6.25rem-env(safe-area-inset-bottom,0px)-env(safe-area-inset-top,0px)),36rem)]"
      >
        <header className="shrink-0 space-y-2.5 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex shrink-0 text-ink" aria-hidden>
              <LucideGlyph icon={UiIcons.fileSheet} size={22} />
            </span>
            <div className="min-w-0">
              <h2 id={titleId} className="truncate font-normal">
                นำเข้าข้อมูล
              </h2>
              <p className="text-xs text-muted">{stepCaption(step)}</p>
            </div>
          </div>
          <ImportStepRail step={step} sheetFlow={kind === "sheet"} />
        </header>

        <div className="column-import-dialog-body min-h-0 space-y-4 overflow-y-auto overscroll-contain px-4 sm:px-5">
        {step === "source" ? (
          <div className="space-y-4">
            <input
              ref={fileRef}
              id="lnw-column-import-file"
              name="lnw-column-import-file"
              className="sr-only"
              type="file"
              multiple
              tabIndex={-1}
              aria-hidden
              accept={acceptForKind(kind === "sheet" ? "xlsx" : kind)}
              onChange={(event) => {
                const picked = selectedFiles(event.target.files);
                if (picked.length === 0) return;
                setFiles((prev) => {
                  const seen = new Set(prev.map(importFileKey));
                  const merged = [...prev];
                  for (const item of picked) {
                    const key = importFileKey(item);
                    if (seen.has(key)) continue;
                    if (merged.length >= IMPORT_FILE_MAX) break;
                    seen.add(key);
                    merged.push(item);
                  }
                  return merged;
                });
                event.target.value = "";
              }}
            />
            <SectionHead icon={UiIcons.driveFolder} title="แหล่งข้อมูล" hint="เลือกชนิดไฟล์หรือลิงก์ชีตที่จะอ่าน" />
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["sheet", "Google Sheet"],
                  ["xlsx", "ไฟล์ Excel"],
                  ["pdf", "ไฟล์ PDF"],
                  ["image", "รูปภาพ"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={kind === value}
                  className={choiceBtnClass(kind === value)}
                  onClick={() => pickSourceKind(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            {kind === "sheet" ? (
              <Field label="ลิงก์หรือรหัสชีต Google">
                <TextInput
                  autoFocus
                  value={sheetInput}
                  onChange={(event) => setSheetInput(event.target.value)}
                  placeholder="ลิงก์ Google Sheet"
                />
              </Field>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-muted">เลือกไฟล์ได้หลายไฟล์ สูงสุด {IMPORT_FILE_MAX} ไฟล์</p>
                <div className="flex flex-wrap items-center gap-2">
                  <GlassHint
                    hint={`เลือกได้สูงสุด ${IMPORT_FILE_MAX} ไฟล์`}
                    showHint={files.length >= IMPORT_FILE_MAX}
                    wrapperClassName="shrink-0"
                  >
                    <Button
                      type="button"
                      variant={hasFiles ? "quiet" : "primary"}
                      className="min-h-11 shrink-0"
                      disabled={files.length >= IMPORT_FILE_MAX}
                      onClick={() => openFilePicker(acceptForKind(kind))}
                    >
                      <LucideGlyph icon={UiIcons.attachFile} size={18} />
                      {hasFiles ? "เพิ่มไฟล์" : "เลือกไฟล์"}
                    </Button>
                  </GlassHint>
                  {hasFiles ? (
                    <span className="rounded-2xl bg-[var(--tone-positive-bg)] px-3 py-2 text-sm text-ink">
                      เลือกแล้ว {files.length} ไฟล์
                    </span>
                  ) : (
                    <span className="rounded-2xl bg-[color-mix(in_srgb,var(--amber)_12%,white)] px-3 py-2 text-sm text-amber">
                      ยังไม่ได้เลือกไฟล์
                    </span>
                  )}
                </div>
                {hasFiles ? (
                  <ul className="max-h-[min(12rem,40vh)] space-y-1.5 overflow-y-auto rounded-2xl border border-[var(--line)] bg-white p-2" aria-label="ไฟล์ที่เลือก">
                    {files.map((item) => {
                      const key = importFileKey(item);
                      return (
                        <li
                          key={key}
                          className="flex min-h-10 items-center gap-2 rounded-xl bg-[var(--tone-positive-bg)] px-2 py-1.5"
                        >
                          <GlassHintTruncated
                            text={item.name}
                            className="min-w-0 flex-1 truncate text-sm text-ink"
                            wrapperClassName="min-w-0 flex-1"
                          />
                          <GlassHint hint="ลบไฟล์" wrapperClassName="shrink-0">
                            <button
                              type="button"
                              className={`glass-btn glass-btn-danger flex size-9 shrink-0 items-center justify-center rounded-xl touch-manipulation ${focusRing}`}
                              aria-label={`ลบ ${item.name}`}
                              onClick={() => setFileRemoveKey(key)}
                            >
                              <DeleteTrashGlyph size={16} />
                            </button>
                          </GlassHint>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            )}
            {!isAiConsentOn(consent) && kind === "image" ? (
              <p className="text-xs text-amber">นำเข้ารูปต้องเปิดความยินยอม AI ในเมนูตั้งค่าก่อน</p>
            ) : null}
            <hr className="home-section-rule" />
            <SectionHead
              icon={UiIcons.fileSheet}
              title="บันทึกลงชีต"
              hint="สร้างชีตใหม่หรือรวมเข้าชีตที่สร้างจากแอปแล้ว"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={destNewSelected}
                className={choiceBtnClass(destNewSelected)}
                onClick={() => setDestMode("new")}
              >
                สร้างชีตใหม่
              </button>
              <GlassHint
                hint="ไม่มีชีตที่หัวคอลัมน์ตรงกับแอป"
                showHint={mergeDestDisabled}
                wrapperClassName="min-w-0 flex-1"
              >
                <button
                  type="button"
                  aria-pressed={destMode === "merge" && !mergeDestDisabled}
                  className={choiceBtnClass(destMode === "merge" && !mergeDestDisabled, mergeDestDisabled)}
                  disabled={mergeDestDisabled}
                  onClick={() => setDestMode("merge")}
                >
                  รวมเข้าชีตเดิม
                </button>
              </GlassHint>
            </div>
            {destMergeActive ? (
              <Field label="ชีตที่จะรวมข้อมูล">
                <GlassSelect
                  value={destSpreadsheetId}
                  options={compatibleSheets.map((sheet) => ({ value: sheet.id, label: sheet.title }))}
                  onChange={setDestSpreadsheetId}
                />
              </Field>
            ) : (
              <Field label="ชื่อชีต (ไม่บังคับ)">
                <TextInput
                  value={destTitle}
                  onChange={(event) => setDestTitle(event.target.value)}
                  placeholder={files[0]?.name || "ชื่อไฟล์ที่นำเข้า"}
                />
              </Field>
            )}
            {schemaIds === null && linkedSheets.length > 0 ? (
              <p className="text-xs text-muted">กำลังตรวจสอบชีตที่เชื่อมไว้…</p>
            ) : null}
            {schemaIds !== null && linkedSheets.length > 0 && compatibleSheets.length === 0 ? (
              <p className="text-xs text-amber">ชีตที่เชื่อมไว้ยังไม่ใช่โครงของแอป — เลือกสร้างชีตใหม่แทน</p>
            ) : null}
            {kind === "sheet" ? (
              <p className="text-xs text-muted">
                ชีตต้นทางจะไม่ถูกแก้ ข้อมูลที่นำเข้าไปอยู่ในชีตปลายทางเท่านั้น
              </p>
            ) : null}
          </div>
        ) : null}

        {step === "map" && preview ? (
          <div className="space-y-3">
            <SectionHead
              icon={UiIcons.sheetList}
              title="จับคู่คอลัมน์"
              hint={
                preview.groups[groupIndex]?.pages.map((page) => page.title).join(", ")
                  ? `กลุ่ม ${groupIndex + 1}/${preview.groups.length} · ${preview.groups[groupIndex]?.pages.map((page) => page.title).join(", ")}`
                  : `กลุ่ม ${groupIndex + 1}/${preview.groups.length}`
              }
            />
            {preview.usedAi ? <p className="text-xs text-muted">คอลัมน์ที่ไม่แน่ใจ AI ช่วยเสนอ — ตรวจก่อนกดนำเข้า</p> : null}
            <ul className="max-h-[40vh] space-y-2 overflow-y-auto rounded-2xl border border-[var(--line)] bg-white p-2">
              {(showSure ? [...unsurePairs, ...surePairs] : unsurePairs.length > 0 ? unsurePairs : surePairs).map((pair) => (
                <li
                  key={`${pair.sourceIndex}-${pair.sourceHeader}`}
                  className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
                >
                  <GlassHintTruncated
                    text={pair.sourceHeader || "(ว่าง)"}
                    className="truncate text-sm text-ink"
                    wrapperClassName="min-w-0"
                  >
                    {pair.confidence === "unsure" ? (
                      <span className="mr-2 inline-block size-2 rounded-full bg-[var(--amber)]" aria-hidden />
                    ) : null}
                    {pair.sourceHeader || "(ว่าง)"}
                  </GlassHintTruncated>
                  <span className="text-xs text-muted">→</span>
                  <GlassSelect
                    value={pair.field ?? ""}
                    options={[
                      { value: "", label: "ไม่ใช้" },
                      ...fieldOptions.map((option) => ({
                        value: option.field,
                        label: option.label,
                        disabled: option.disabled && option.field !== pair.field,
                      })),
                    ]}
                    onChange={(next) => setPairField(pair.sourceIndex, next)}
                  />
                </li>
              ))}
            </ul>
            {surePairs.length > 0 ? (
              <button type="button" className={`text-xs text-muted underline-offset-2 hover:underline ${focusRing}`} onClick={() => setShowSure((value) => !value)}>
                {showSure ? "ซ่อนคอลัมน์ที่จับคู่แล้ว" : `ดูคอลัมน์ที่จับคู่แล้ว (${surePairs.length})`}
              </button>
            ) : null}
            {preview.groups.length > 1 ? (
              <div className="flex justify-between gap-2">
                <button type="button" className={`text-xs text-muted ${focusRing}`} disabled={groupIndex === 0} onClick={() => setGroupIndex((index) => index - 1)}>
                  กลุ่มก่อน
                </button>
                <button
                  type="button"
                  className={`text-xs text-muted ${focusRing}`}
                  disabled={groupIndex >= preview.groups.length - 1}
                  onClick={() => setGroupIndex((index) => index + 1)}
                >
                  กลุ่มถัดไป
                </button>
              </div>
            ) : null}
            {!canImportGroup ? (
              <p className="text-xs text-amber">ต้องจับคู่ 「ชื่อซัพพลายเออร์」หรือ 「เลขที่ใบ」อย่างน้อยหนึ่งคอลัมน์</p>
            ) : null}
          </div>
        ) : null}

        {step === "done" ? (
          <div className="rounded-2xl bg-[var(--tone-positive-bg)] px-4 py-3 text-sm text-ink">{resultNote}</div>
        ) : null}

        {importProgress ? (
          <HomeImportProgress
            progress={importProgress}
            lead={importProgressLead}
            plain
            progressLabel={destMode === "merge" && linkedSheets.length > 0 ? "ความคืบหน้าการรวมข้อมูล" : "ความคืบหน้าการนำเข้า"}
            onCancel={pending && importProgress.status === "processing" ? cancelImportProgress : undefined}
            onReverseComplete={handleImportReverseComplete}
          />
        ) : null}

        {error ? <p className="text-sm text-amber">{error}</p> : null}
        {step === "source" && !sourceProceedReady && !pending ? (
          <p className="text-end text-xs text-muted">
            {importBlockedByAi
              ? "เปิดความยินยอม AI ในตั้งค่าเพื่อนำเข้ารูป"
              : kind === "sheet"
                ? sheetInput.trim().length > 0 && !hasSheetLink
                  ? "ลิงก์หรือรหัสชีตไม่ถูกต้อง"
                  : "วางลิงก์หรือรหัสชีตก่อนดำเนินการต่อ"
                : !destReady
                  ? "เลือกชีตปลายทางก่อนนำเข้า"
                  : "เลือกไฟล์ก่อนนำเข้า"}
          </p>
        ) : null}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--line)] px-4 py-3 sm:px-5">
          <Button type="button" variant="quiet" className="min-h-11" disabled={pending} onClick={onDismiss}>
            {step === "done" ? "ปิด" : "ยกเลิก"}
          </Button>
          {step === "source" ? (
            <>
              {kind === "sheet" ? (
                <GlassHint
                  hint="ชีตที่หัวคอลัมน์ตรงแอปครบแล้ว ใช้เป็นชีตหลักได้โดยไม่คัดลอกข้อมูล"
                  wrapperClassName="shrink-0"
                >
                  <Button
                    type="button"
                    variant={hasSheetLink ? "quiet" : "cancel"}
                    className={`min-h-11 ${!hasSheetLink ? "opacity-70" : ""}`}
                    disabled={pending || !hasSheetLink}
                    onClick={() => void connectAppSheet()}
                  >
                    ใช้ชีตนี้เป็นชีตหลัก
                  </Button>
                </GlassHint>
              ) : null}
              <Button
                type="button"
                variant={sourceProceedReady ? "primary" : "cancel"}
                className="min-h-11"
                disabled={!sourceProceedReady}
                onClick={() => void (kind === "sheet" ? previewSheet() : runImport())}
              >
                {pending
                  ? importProgress
                    ? `${importProgressLead} ${Math.round(importSmooth.display ?? importProgress.percent)}%`
                    : "กำลังอ่านข้อมูล…"
                  : kind === "sheet"
                    ? "ถัดไป"
                    : "นำเข้า"}
              </Button>
            </>
          ) : null}
          {step === "map" ? (
            <>
              <Button type="button" variant="quiet" className="min-h-11" disabled={pending} onClick={() => setStep("source")}>
                กลับ
              </Button>
              <Button
                type="button"
                variant={anyGroupReady ? "primary" : "cancel"}
                className="min-h-11"
                disabled={pending || !anyGroupReady || !destReady}
                onClick={() => void runImport()}
              >
                {pending ? "กำลังนำเข้า…" : "นำเข้า"}
              </Button>
            </>
          ) : null}
        </footer>
      </div>
    </DismissibleOverlay>
    <ConfirmDialog
      open={duplicateOpen}
      onDismiss={() => setDuplicateOpen(false)}
      title="ข้อมูลเดิม"
      description={
        <SyncTargetSummary
          sheetName={linkedSheetTitle(linkedSheets, destSpreadsheetId)}
          folderName={driveFolderTitle([])}
        >
          <p className="text-sm text-muted">ข้อมูลเหมือนที่มีในชีตแล้ว จึงไม่บันทึกซ้ำ</p>
        </SyncTargetSummary>
      }
      descriptionClassName="w-full max-w-none"
      wide
      confirmLabel="รับทราบ"
      tone="notice"
      noticeKind="warn"
    />
    <ConfirmDialog
      open={fileRemoveKey != null}
      onDismiss={() => setFileRemoveKey(null)}
      title="ลบไฟล์นี้จากรายการ?"
      confirmLabel="ลบ"
      onConfirm={() => {
        if (fileRemoveKey) removeFile(fileRemoveKey);
        setFileRemoveKey(null);
      }}
    />
    </>
  );
}
