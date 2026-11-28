"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { X } from "lucide-react";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { Button, Field, TextInput, focusRing } from "@/components/ui";
import {
  ALL_MAPPABLE_FIELDS,
  mappingReady,
  mappedFieldIndexes,
  sectionOfField,
  type ColumnPair,
  type HeaderGroup,
  type MapSection,
} from "@/lib/import/column-map";
import { HomeImportProgress } from "@/components/home-import-progress";
import { selectedFiles } from "@/lib/capture-file-picker";
import type { CaptureBatchProgress } from "@/lib/capture-ingest";
import { IMPORT_FILE_MAX } from "@/lib/import/limits";
import type { LinkedSheet } from "@/lib/linked-sheets";
import { isAiConsentOn, type AiConsent } from "@/types/procurement";
import { useSmoothPercent } from "@/hooks/use-smooth-percent";

type Step = "source" | "map" | "dest" | "done";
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

const SECTION_LABEL: Record<MapSection, string> = {
  suppliers: "ร้านผู้ขาย",
  quotes_and_bills: "หัวใบ",
  line_items: "รายการสินค้า",
  bank_accounts: "บัญชีธนาคาร",
};

const FIELD_LABEL: Record<string, string> = {
  supplier_name: "ชื่อซัพพลายเออร์",
  doc_number: "เลขที่ใบ",
  doc_date: "วันที่เอกสาร",
  item_name: "ชื่อสินค้า",
  original_qty: "จำนวน",
  original_unit: "หน่วย",
  line_amount: "จำนวนเงิน",
  printed_unit_price: "ราคาต่อหน่วย",
  bank_name: "ธนาคาร",
  account_number: "เลขบัญชี",
  account_name: "ชื่อบัญชี",
};

function fieldLabel(field: string): string {
  return FIELD_LABEL[field] ?? field;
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

/** Selected = green tint; idle = white; disabled = faded. */
function choiceBtnClass(selected: boolean, disabled = false): string {
  const base = `min-h-11 rounded-2xl border px-3 text-sm transition touch-manipulation ${focusRing}`;
  if (disabled) {
    return `${base} cursor-not-allowed border-[var(--line)] bg-[color-mix(in_srgb,var(--line)_40%,white)] text-muted/80 opacity-70`;
  }
  if (selected) {
    return `${base} border-[var(--emerald)] bg-[var(--tone-positive-bg)] text-ink shadow-[0_1px_2px_rgba(58,82,120,0.08)]`;
  }
  return `${base} border-[var(--line)] bg-white text-muted hover:border-[var(--emerald)] hover:text-ink`;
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
  const importCreepRef = useRef<ReturnType<typeof setInterval> | null>(null);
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
    importSmooth.aim(importProgress.percent);
  }, [importProgress, importSmooth.aim, importSmooth.clear]);

  useEffect(() => {
    if (!open) return;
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
    setResultNote("");
    setDuplicateOpen(false);
    setImportProgress(null);
    importPercentRef.current = 0;
    if (importCreepRef.current) {
      clearInterval(importCreepRef.current);
      importCreepRef.current = null;
    }
  }, [open, activeSpreadsheetId, linkedSheets]);

  useEffect(() => {
    return () => {
      if (importCreepRef.current) clearInterval(importCreepRef.current);
    };
  }, []);

  const currentPairs = groupPairs[groupIndex] ?? [];
  const unsurePairs = currentPairs.filter((pair) => pair.confidence !== "sure" && pair.sourceHeader.trim());
  const surePairs = currentPairs.filter((pair) => pair.confidence === "sure");
  const canImportGroup = mappingReady(currentPairs);
  const anyGroupReady = groupPairs.some((pairs) => mappingReady(pairs));
  const hasFiles = files.length > 0;
  const hasSheetLink = sheetInput.trim().length >= 8;
  const importInputReady = kind === "sheet" ? hasSheetLink : hasFiles;
  const importBlockedByAi = kind === "image" && !isAiConsentOn(consent);
  const canImport = importInputReady && !importBlockedByAi && !pending;
  const mergeDestDisabled = linkedSheets.length === 0;
  const destNewSelected = destMode === "new" || mergeDestDisabled;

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
      label: `${SECTION_LABEL[sectionOfField(field) ?? "quotes_and_bills"]} · ${fieldLabel(field)}`,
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
        body: JSON.stringify({ input: sheetInput }),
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
    const dest = spreadsheetId
      ? "merge"
      : linkedSheets.length > 0
        ? destMode
        : "new";
    form.set("destMode", dest);
    form.set("destTitle", destTitle || (kind === "sheet" ? "ชีตที่นำเข้า" : file?.name || files[0]?.name || "ข้อมูลจัดซื้อ"));
    form.set("sourceLabel", kind === "sheet" ? sheetInput : file?.name || files[0]?.name || "");
    form.set("knownTitles", JSON.stringify(linkedSheets.map((sheet) => sheet.title)));
    const targetId = spreadsheetId ?? (destMode === "merge" ? destSpreadsheetId : "");
    if (targetId) form.set("destSpreadsheetId", targetId);
    if (kind === "sheet") form.set("input", sheetInput);
    if (file) form.append("file", file);
    return form;
  }

  function stopImportCreep() {
    if (importCreepRef.current) {
      clearInterval(importCreepRef.current);
      importCreepRef.current = null;
    }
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

  function startImportCreep(cap: number) {
    stopImportCreep();
    importCreepRef.current = setInterval(() => {
      if (importPercentRef.current >= cap) return;
      const next = Math.min(cap, importPercentRef.current + 1);
      setImportProgress((prev) => {
        if (!prev) return prev;
        importPercentRef.current = next;
        return { ...prev, percent: next };
      });
    }, 160);
  }

  async function withImportCreep<T>(cap: number, work: () => Promise<T>): Promise<T> {
    startImportCreep(cap);
    try {
      return await work();
    } finally {
      stopImportCreep();
    }
  }

  async function animateImportPercentTo(target: number, durationMs = 520) {
    const start = importPercentRef.current;
    if (start >= target) {
      setImportProgress((prev) => {
        if (!prev) return prev;
        importPercentRef.current = target;
        return { ...prev, percent: target, status: target >= 100 ? "done" : prev.status };
      });
      return;
    }
    const steps = Math.max(6, Math.ceil((target - start) / 4));
    const stepMs = durationMs / steps;
    for (let step = 1; step <= steps; step += 1) {
      const percent = Math.round(start + ((target - start) * step) / steps);
      setImportProgress((prev) => {
        if (!prev) return prev;
        importPercentRef.current = percent;
        return { ...prev, percent, status: percent >= 100 ? "done" : prev.status };
      });
      await importDelay(stepMs);
    }
  }

  async function finishImportProgress(fileName: string, index: number, total: number) {
    setImportProgress((prev) =>
      prev ? { ...prev, fileName, index, total, status: "processing" } : prev,
    );
    await animateImportPercentTo(100);
    await importDelay(420);
    setImportProgress(null);
    importPercentRef.current = 0;
  }

  function clearImportProgress() {
    stopImportCreep();
    setImportProgress(null);
    importPercentRef.current = 0;
  }

  async function postImport(form: FormData): Promise<FullImportResponse & { ok: boolean; status: number }> {
    const response = await fetch("/api/import/full", { method: "POST", body: form });
    const data = (await response.json()) as FullImportResponse;
    return { ...data, ok: response.ok, status: response.status };
  }

  async function runImport() {
    setPending(true);
    setError("");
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
        const data = await withImportCreep(94, () => postImport(buildImportForm(null)));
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
          const file = files[index]!;
          progressFileName = file.name;
          progressIndex = index;
          const sliceStart = (index / total) * 82;
          const sliceEnd = ((index + 1) / total) * 82;
          const creepCap = Math.max(sliceStart + 6, sliceEnd - 3);
          setMergeProgress(index, total, file.name, "processing", Math.max(2, sliceStart + 1), "วิเคราะห์ไฟล์และบันทึกชีต");
          const data = await withImportCreep(creepCap, () => postImport(buildImportForm(file, spreadsheetId || undefined)));
          if (!data.ok || !data.spreadsheetId) {
            setError(data.error ?? data.blocked?.[0] ?? "นำเข้าไม่สำเร็จ");
            setImportProgress((prev) => (prev ? { ...prev, status: "error" } : prev));
            stopImportCreep();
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
          await fetch("/api/drive/upload", { method: "POST", body: upload });
        });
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
      setError("นำเข้าไม่สำเร็จ");
      setImportProgress((prev) => (prev ? { ...prev, status: "error" } : prev));
      clearImportProgress();
    } finally {
      setPending(false);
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
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="glass-card space-y-4 rounded-3xl p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="inline-flex shrink-0 text-ink" aria-hidden>
            <LucideGlyph icon={UiIcons.fileSheet} size={22} />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="font-normal">
              เชื่อมต่อข้อมูล
            </h2>
            <p className="text-xs text-muted">
              {step === "source" && "อ่านทั้งไฟล์ ถ้าข้อมูลเหมือนในชีตจะไม่บันทึก"}
              {step === "map" && "ยืนยันคู่คอลัมน์ทีละกลุ่ม"}
              {step === "dest" && "เลือกชีตปลายทาง"}
              {step === "done" && "นำเข้าเสร็จแล้ว"}
            </p>
          </div>
        </div>

        {step === "source" ? (
          <div className="space-y-3">
            <input
              ref={fileRef}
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
            <p className="text-xs text-muted">กรอบเขียว = เลือกอยู่ · สีจาง = กดไม่ได้</p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["sheet", "ลิงก์ Sheet"],
                  ["xlsx", "ไฟล์ Excel"],
                  ["pdf", "ไฟล์ PDF"],
                  ["image", "รูปภาพ"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={choiceBtnClass(kind === value)}
                  onClick={() => pickSourceKind(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            {kind === "sheet" ? (
              <Field label="ลิงก์หรือรหัสชีต">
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
                  <Button
                    type="button"
                    variant={hasFiles ? "quiet" : "primary"}
                    className="min-h-11 shrink-0"
                    disabled={files.length >= IMPORT_FILE_MAX}
                    title={files.length >= IMPORT_FILE_MAX ? `เลือกได้สูงสุด ${IMPORT_FILE_MAX} ไฟล์` : undefined}
                    onClick={() => openFilePicker(acceptForKind(kind))}
                  >
                    {hasFiles ? "เพิ่มไฟล์" : "เลือกไฟล์"}
                  </Button>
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
                          <span className="min-w-0 flex-1 truncate text-sm text-ink" title={item.name}>
                            {item.name}
                          </span>
                          <button
                            type="button"
                            className={`glass-btn flex size-9 shrink-0 items-center justify-center rounded-xl touch-manipulation ${focusRing}`}
                            aria-label={`ลบ ${item.name}`}
                            onClick={() => setFileRemoveKey(key)}
                          >
                            <LucideGlyph icon={X} size={16} className="text-[var(--color-destructive)]" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            )}
            {!isAiConsentOn(consent) && kind === "image" ? (
              <p className="text-xs text-amber">รูปต้องเปิดความยินยอม AI ก่อน ปุ่มนำเข้าจึงกดไม่ได้</p>
            ) : null}
            <p className="text-xs text-muted">ชีตปลายทาง</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={choiceBtnClass(destNewSelected)} onClick={() => setDestMode("new")}>
                สร้างชีตใหม่
              </button>
              <button
                type="button"
                className={choiceBtnClass(destMode === "merge" && !mergeDestDisabled, mergeDestDisabled)}
                disabled={mergeDestDisabled}
                title={mergeDestDisabled ? "ยังไม่มีชีตที่เชื่อม" : undefined}
                onClick={() => setDestMode("merge")}
              >
                รวมชีตที่มี
              </button>
            </div>
            {destMode === "new" ? (
              <Field label="ชื่อชีต (ไม่บังคับ)">
                <TextInput
                  value={destTitle}
                  onChange={(event) => setDestTitle(event.target.value)}
                  placeholder={files[0]?.name || "ชื่อไฟล์ที่นำเข้า"}
                />
              </Field>
            ) : (
              <Field label="ชีตที่จะรวมข้อมูล">
                <select
                  className={`min-h-11 w-full rounded-2xl border border-[var(--line)] bg-white px-3 text-sm text-ink ${focusRing}`}
                  value={destSpreadsheetId}
                  onChange={(event) => setDestSpreadsheetId(event.target.value)}
                >
                  {linkedSheets.map((sheet) => (
                    <option key={sheet.id} value={sheet.id}>
                      {sheet.title}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>
        ) : null}

        {step === "map" && preview ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">
              กลุ่ม {groupIndex + 1}/{preview.groups.length}
              {preview.groups[groupIndex]?.pages.map((page) => page.title).join(", ")
                ? ` · ${preview.groups[groupIndex]?.pages.map((page) => page.title).join(", ")}`
                : ""}
            </p>
            <ul className="max-h-[40vh] space-y-2 overflow-y-auto">
              {(showSure ? [...unsurePairs, ...surePairs] : unsurePairs.length > 0 ? unsurePairs : surePairs).map((pair) => (
                <li key={`${pair.sourceIndex}-${pair.sourceHeader}`} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <span className="truncate text-sm text-ink" title={pair.sourceHeader}>
                    {pair.confidence === "unsure" ? (
                      <span className="mr-2 inline-block size-2 rounded-full bg-[var(--amber)]" aria-hidden />
                    ) : null}
                    {pair.sourceHeader || "(ว่าง)"}
                  </span>
                  <span className="text-xs text-muted">→</span>
                  <select
                    className={`min-h-11 w-full rounded-2xl border border-[var(--line)] bg-white px-2 text-sm ${focusRing}`}
                    value={pair.field ?? ""}
                    onChange={(event) => setPairField(pair.sourceIndex, event.target.value)}
                  >
                    <option value="">ไม่ใช้</option>
                    {fieldOptions.map((option) => (
                      <option
                        key={option.field}
                        value={option.field}
                        disabled={option.disabled && option.field !== pair.field}
                      >
                        {option.label}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
            {surePairs.length > 0 ? (
              <button type="button" className={`text-xs text-muted underline-offset-2 hover:underline ${focusRing}`} onClick={() => setShowSure((value) => !value)}>
                {showSure ? "ซ่อนคู่ที่ชัวร์" : `เปิดคู่ที่ชัวร์ (${surePairs.length})`}
              </button>
            ) : null}
            {!canImportGroup ? <p className="text-xs text-amber">เลือกชื่อซัพพลายเออร์หรือเลขที่ใบอย่างน้อยหนึ่งช่อง</p> : null}
          </div>
        ) : null}

        {step === "dest" ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                className={`min-h-11 rounded-2xl border px-3 text-sm ${focusRing} ${
                  destMode === "new" ? "border-[var(--emerald)] text-ink" : "border-[var(--line)] text-muted"
                }`}
                onClick={() => setDestMode("new")}
              >
                สร้างชีตใหม่
              </button>
              <button
                type="button"
                className={`min-h-11 rounded-2xl border px-3 text-sm ${focusRing} ${
                  destMode === "merge" ? "border-[var(--emerald)] text-ink" : "border-[var(--line)] text-muted"
                }`}
                disabled={linkedSheets.length === 0}
                onClick={() => setDestMode("merge")}
              >
                รวมชีตที่มี
              </button>
            </div>
            {destMode === "new" ? (
              <Field label="ชื่อชีต">
                <TextInput
                  value={destTitle}
                  onChange={(event) => setDestTitle(event.target.value)}
                  placeholder={preview?.sourceLabel || "ชื่อไฟล์"}
                />
              </Field>
            ) : (
              <Field label="ชีตปลายทาง">
                <select
                  className={`min-h-11 w-full rounded-2xl border border-[var(--line)] bg-white px-3 text-sm ${focusRing}`}
                  value={destSpreadsheetId}
                  onChange={(event) => setDestSpreadsheetId(event.target.value)}
                >
                  {linkedSheets.map((sheet) => (
                    <option key={sheet.id} value={sheet.id}>
                      {sheet.title}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>
        ) : null}

        {step === "done" ? <p className="text-sm text-ink">{resultNote}</p> : null}

        {importProgress ? (
          <HomeImportProgress
            progress={importProgress}
            lead={importProgressLead}
            plain
            progressLabel={destMode === "merge" && linkedSheets.length > 0 ? "ความคืบหน้าการรวมข้อมูล" : "ความคืบหน้าการนำเข้า"}
          />
        ) : null}

        {error ? <p className="text-sm text-amber">{error}</p> : null}
        {step === "source" && !canImport && !pending ? (
          <p className="text-end text-xs text-muted">
            {importBlockedByAi
              ? "เปิดความยินยอม AI ในตั้งค่าเพื่อนำเข้ารูป"
              : kind === "sheet"
                ? "วางลิงก์ชีตให้ครบก่อนกดนำเข้า"
                : "เลือกไฟล์ก่อนกดนำเข้า"}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="quiet" className="min-h-11" disabled={pending} onClick={onDismiss}>
            {step === "done" ? "ปิด" : "ยกเลิก"}
          </Button>
          {step === "source" ? (
            <>
              {kind === "sheet" ? (
                <Button
                  type="button"
                  variant={hasSheetLink ? "quiet" : "cancel"}
                  className={`min-h-11 ${!hasSheetLink ? "opacity-70" : ""}`}
                  disabled={pending || !hasSheetLink}
                  onClick={() => void connectAppSheet()}
                >
                  เชื่อมชีตโครงแอป
                </Button>
              ) : null}
              <Button
                type="button"
                variant={canImport ? "primary" : "cancel"}
                className="min-h-11"
                disabled={!canImport}
                onClick={() => void runImport()}
              >
                {pending
                  ? importProgress
                    ? `${importProgressLead} ${importSmooth.display ?? importProgress.percent}%`
                    : "กำลังอ่านข้อมูล…"
                  : "นำเข้า"}
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </DismissibleOverlay>
    <ConfirmDialog
      open={duplicateOpen}
      onDismiss={() => setDuplicateOpen(false)}
      title="ข้อมูลเดิม"
      description="ข้อมูลเหมือนที่มีในชีตแล้ว จึงไม่บันทึกลง Sheet และ Drive"
      confirmLabel="รับทราบ"
      tone="notice"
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
