"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/app-state";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { Button, Field, TextInput, ThaiDateInput, focusRing } from "@/components/ui";
import {
  ensureCompanies,
  listIssuedPos,
  rememberIssuedPo,
  type CompanyRecord,
} from "@/lib/companies/store";
import { formatPoNumber, nextPoSequence } from "@/lib/po/number";
import { buildPurchaseOrderPdf, loadPoFont } from "@/lib/po/pdf";
import type { PoLaunch, PoLaunchLine } from "@/lib/po/types";

const areaClass =
  "glass-chip min-h-12 w-full rounded-2xl px-3 py-2 text-base text-ink outline-none focus:border-emerald/40 focus:ring-2 focus:ring-emerald/15";

function pdfBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: "application/pdf" });
}

function qtyOf(value: string): number {
  const n = Number.parseFloat(value.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function PoForm({ launch, onClose }: { launch: PoLaunch; onClose: () => void }) {
  const app = useApp();
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [number, setNumber] = useState("");
  const [numberTouched, setNumberTouched] = useState(false);
  const [docDate, setDocDate] = useState(launch.docDate);
  const [deliveryDate, setDeliveryDate] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [includeVat, setIncludeVat] = useState(launch.includeVat);
  const [billDiscount, setBillDiscount] = useState(launch.billDiscount || "0");
  const [sellerName, setSellerName] = useState(launch.sellerName);
  const [sellerAddress, setSellerAddress] = useState(launch.sellerAddress);
  const [sellerTaxId, setSellerTaxId] = useState(launch.sellerTaxId);
  const [sellerPhone, setSellerPhone] = useState(launch.sellerPhone);
  const [sellerContact, setSellerContact] = useState(launch.sellerContact);
  const [lines, setLines] = useState<PoLaunchLine[]>(launch.lines);
  const [folders, setFolders] = useState<{ id: string; name: string }[]>([]);
  const [folderId, setFolderId] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"download" | "drive" | "">("");
  const previewRef = useRef("");
  const bytesRef = useRef<Uint8Array | null>(null);

  useEffect(() => {
    let cancelled = false;
    void ensureCompanies().then((rows) => {
      if (cancelled) return;
      setCompanies(rows);
      const preferred = rows.find((row) => row.isDefault) ?? rows[0];
      setCompanyId(preferred?.id ?? "");
      setPaymentTerms(preferred?.paymentTerms ?? "");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!app.signedIn) return;
    let cancelled = false;
    void fetch("/api/drive/folder")
      .then((response) => response.json())
      .then((data: { folders?: { id: string; name: string }[] }) => {
        if (!cancelled) setFolders(data.folders ?? []);
      })
      .catch(() => {
        if (!cancelled) setFolders([]);
      });
    return () => {
      cancelled = true;
    };
  }, [app.signedIn]);

  const company = companies.find((row) => row.id === companyId) ?? null;

  useEffect(() => {
    if (!launch || !company || numberTouched || !docDate) return;
    let cancelled = false;
    void listIssuedPos(company.id).then((rows) => {
      if (cancelled) return;
      setNumber(formatPoNumber(docDate, nextPoSequence(rows.map((row) => row.number), docDate)));
    });
    return () => {
      cancelled = true;
    };
  }, [launch, company, docDate, numberTouched]);

  useEffect(() => {
    if (!launch || !company) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const font = await loadPoFont();
          const logo = company.logo ? new Uint8Array(await company.logo.arrayBuffer()) : null;
          const bytes = await buildPurchaseOrderPdf(
            {
              company,
              logoPng: logo,
              number,
              docDate,
              deliveryDate,
              paymentTerms,
              sellerName,
              sellerAddress,
              sellerTaxId,
              sellerPhone,
              sellerContact,
              lines,
              billDiscount,
              includeVat,
            },
            font,
          );
          if (cancelled) return;
          bytesRef.current = bytes;
          const url = URL.createObjectURL(pdfBlob(bytes));
          if (previewRef.current) URL.revokeObjectURL(previewRef.current);
          previewRef.current = url;
          setPreviewUrl(url);
          setNote("");
        } catch {
          if (!cancelled) setNote("สร้างตัวอย่างไม่ได้");
        }
      })();
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    launch,
    company,
    number,
    docDate,
    deliveryDate,
    paymentTerms,
    sellerName,
    sellerAddress,
    sellerTaxId,
    sellerPhone,
    sellerContact,
    lines,
    billDiscount,
    includeVat,
  ]);

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  function usableLines(): boolean {
    return lines.some((line) => line.description.trim() && qtyOf(line.quantity) > 0);
  }

  async function remember(drive?: { url?: string; id?: string }) {
    if (!company || !number.trim()) return;
    const previous = (await listIssuedPos(company.id)).find((row) => row.number === number.trim());
    await rememberIssuedPo({
      id: `${company.id}:${number.trim()}`,
      companyId: company.id,
      number: number.trim(),
      docDate,
      supplierName: sellerName.trim(),
      driveUrl: drive?.url ?? previous?.driveUrl,
      driveFileId: drive?.id ?? previous?.driveFileId,
      createdAt: previous?.createdAt ?? new Date().toISOString(),
    });
    setNumberTouched(true);
  }

  async function download() {
    if (!number.trim()) {
      setNote("ใส่เลขที่ใบ");
      return;
    }
    if (!usableLines()) {
      setNote("ใส่รายการอย่างน้อย 1 แถว");
      return;
    }
    const bytes = bytesRef.current;
    if (!bytes) {
      setNote("ตัวอย่างยังไม่พร้อม");
      return;
    }
    setBusy("download");
    try {
      const url = URL.createObjectURL(pdfBlob(bytes));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${number.trim()}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      await remember();
      setNote("ดาวน์โหลดแล้ว");
    } finally {
      setBusy("");
    }
  }

  async function saveDrive() {
    if (!app.signedIn) {
      setNote("ล็อกอินก่อนเก็บใน Drive");
      return;
    }
    if (!number.trim() || !usableLines()) {
      setNote(!number.trim() ? "ใส่เลขที่ใบ" : "ใส่รายการอย่างน้อย 1 แถว");
      return;
    }
    const bytes = bytesRef.current;
    if (!bytes) {
      setNote("ตัวอย่างยังไม่พร้อม");
      return;
    }
    setBusy("drive");
    try {
      let parent = folderId;
      if (launch?.driveFileId) {
        const response = await fetch(`/api/drive/folder?parentOf=${encodeURIComponent(launch.driveFileId)}`);
        const data = (await response.json()) as { folderId?: string };
        parent = data.folderId ?? "";
      }
      const body = new FormData();
      body.set("file", new File([pdfBlob(bytes)], `${number.trim()}.pdf`, { type: "application/pdf" }));
      if (parent) body.set("folderId", parent);
      const response = await fetch("/api/drive/upload", { method: "POST", body });
      const data = (await response.json()) as { id?: string; url?: string; error?: string };
      if (!response.ok || !data.id) {
        setNote(data.error ?? "เก็บไฟล์ใน Drive ไม่ได้");
        return;
      }
      await remember({ url: data.url, id: data.id });
      setNote("เก็บใน Drive แล้ว");
    } finally {
      setBusy("");
    }
  }

  function patchLine(id: string, partial: Partial<PoLaunchLine>) {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...partial } : line)));
  }

  return (
    <DismissibleOverlay
      open
      onDismiss={() => {
        if (!busy) onClose();
      }}
      contentClassName="mx-auto w-full max-w-[min(72rem,calc(100%-0.5rem))]"
    >
      <div role="dialog" aria-modal="true" aria-label="ใบสั่งซื้อ" className="glass-card max-h-[calc(100vh-1.5rem)] overflow-y-auto rounded-3xl p-4 sm:p-5">
        <h2 className="font-normal">ใบสั่งซื้อ</h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div className="space-y-3">
            {companies.length > 1 ? (
              <Field label="บริษัท">
                <select
                  className={`${areaClass} ${focusRing}`}
                  value={companyId}
                  onChange={(event) => {
                    const next = companies.find((row) => row.id === event.target.value);
                    setCompanyId(event.target.value);
                    if (next) setPaymentTerms(next.paymentTerms);
                  }}
                >
                  {companies.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.legalName}
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <p className="text-sm text-ink">{company?.legalName}</p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="เลขที่">
                <TextInput
                  value={number}
                  onChange={(event) => {
                    setNumberTouched(true);
                    setNumber(event.target.value);
                  }}
                />
              </Field>
              <Field label="วันที่เอกสาร">
                <ThaiDateInput value={docDate} onChange={setDocDate} />
              </Field>
              <Field label="วันที่กำหนดส่ง">
                <ThaiDateInput value={deliveryDate} onChange={setDeliveryDate} />
              </Field>
              <Field label="เงื่อนไขการชำระ">
                <TextInput value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} />
              </Field>
            </div>
            <Field label="ผู้ขาย">
              <TextInput value={sellerName} disabled={launch?.lockSeller} onChange={(event) => setSellerName(event.target.value)} />
            </Field>
            <Field label="ที่อยู่ผู้ขาย">
              <textarea
                className={areaClass}
                rows={2}
                value={sellerAddress}
                disabled={launch?.lockSeller}
                onChange={(event) => setSellerAddress(event.target.value)}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="เลขภาษีผู้ขาย">
                <TextInput value={sellerTaxId} disabled={launch?.lockSeller} onChange={(event) => setSellerTaxId(event.target.value)} />
              </Field>
              <Field label="โทรผู้ขาย">
                <TextInput value={sellerPhone} disabled={launch?.lockSeller} onChange={(event) => setSellerPhone(event.target.value)} />
              </Field>
            </div>
            <Field label="ผู้ติดต่อ">
              <TextInput value={sellerContact} onChange={(event) => setSellerContact(event.target.value)} />
            </Field>
            <div className="flex items-center justify-between gap-3">
              <Field label="ส่วนลดท้ายบิล">
                <TextInput value={billDiscount} inputMode="decimal" onChange={(event) => setBillDiscount(event.target.value)} />
              </Field>
              <button
                type="button"
                aria-pressed={includeVat}
                className={`spring mt-6 min-h-11 shrink-0 rounded-xl px-3 text-sm ${
                  includeVat
                    ? "glass-chip tone-surface tone-surface--positive text-emerald"
                    : `glass-chip tone-surface tone-surface--neutral text-muted ${focusRing}`
                }`}
                onClick={() => setIncludeVat((on) => !on)}
              >
                +vat
              </button>
            </div>
            <div className="space-y-2">
              <p className="text-sm text-ink">รายการ</p>
              {lines.map((line, index) =>
                launch?.lockLines ? (
                  <p key={line.id} className="text-sm text-ink">
                    {index + 1}. {line.description || "—"} · {line.quantity} {line.unit} · {line.unitPrice}
                  </p>
                ) : (
                  <div key={line.id} className="space-y-2 rounded-2xl border border-[var(--line)] p-2">
                    <textarea
                      className={areaClass}
                      rows={2}
                      aria-label={`รายการ ${index + 1}`}
                      value={line.description}
                      onChange={(event) => patchLine(line.id, { description: event.target.value })}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <TextInput
                        aria-label="จำนวน"
                        value={line.quantity}
                        inputMode="decimal"
                        onChange={(event) => patchLine(line.id, { quantity: event.target.value })}
                      />
                      <TextInput
                        aria-label="หน่วย"
                        value={line.unit}
                        onChange={(event) => patchLine(line.id, { unit: event.target.value })}
                      />
                      <TextInput
                        aria-label="ราคาต่อหน่วย"
                        value={line.unitPrice}
                        inputMode="decimal"
                        onChange={(event) => patchLine(line.id, { unitPrice: event.target.value })}
                      />
                      <TextInput
                        aria-label="ส่วนลด"
                        value={line.discount}
                        inputMode="decimal"
                        onChange={(event) => patchLine(line.id, { discount: event.target.value })}
                      />
                    </div>
                    {lines.length > 1 ? (
                      <Button type="button" variant="quiet" className="min-h-11" onClick={() => setLines((current) => current.filter((row) => row.id !== line.id))}>
                        ลบแถว
                      </Button>
                    ) : null}
                  </div>
                ),
              )}
              {!launch?.lockLines ? (
                <Button
                  type="button"
                  variant="quiet"
                  className="min-h-11"
                  onClick={() =>
                    setLines((current) => [
                      ...current,
                      {
                        id: crypto.randomUUID(),
                        description: "",
                        quantity: "1",
                        unit: "",
                        unitPrice: "",
                        discount: "0",
                      },
                    ])
                  }
                >
                  เพิ่มแถว
                </Button>
              ) : null}
            </div>
            {!launch?.driveFileId && app.signedIn ? (
              <Field label="โฟลเดอร์ Drive">
                <select className={`${areaClass} ${focusRing}`} value={folderId} onChange={(event) => setFolderId(event.target.value)}>
                  <option value="">โฟลเดอร์ Lnwcost</option>
                  {folders.map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
                </select>
              </Field>
            ) : null}
            {launch?.driveFileId ? <p className="text-xs text-muted">เก็บคู่กับไฟล์ใบเสนอราคา</p> : null}
            {note ? <p className="text-sm text-ink">{note}</p> : null}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="button" variant="primary" className="min-h-11 sm:flex-1" disabled={busy !== ""} onClick={() => void download()}>
                {busy === "download" ? "กำลังดาวน์โหลด…" : "ดาวน์โหลด PDF"}
              </Button>
              <Button type="button" variant="quiet" className="min-h-11 sm:flex-1" disabled={busy !== ""} onClick={() => void saveDrive()}>
                {busy === "drive" ? "กำลังเก็บ…" : "เก็บใน Drive"}
              </Button>
              <Button type="button" variant="cancel" className="min-h-11 sm:flex-1" disabled={busy !== ""} onClick={onClose}>
                ปิด
              </Button>
            </div>
          </div>
          <div className="min-h-80 overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
            {previewUrl ? (
              <iframe title="ตัวอย่างใบสั่งซื้อ" src={previewUrl} className="h-[70vh] min-h-80 w-full" />
            ) : (
              <p className="p-4 text-sm text-muted">กำลังจัดหน้า</p>
            )}
          </div>
        </div>
      </div>
    </DismissibleOverlay>
  );
}

export function PoEditor({ launch, onClose }: { launch: PoLaunch | null; onClose: () => void }) {
  if (!launch) return null;
  const formKey = `${launch.docDate}:${launch.sellerName}:${launch.lines.map((line) => line.id).join(",")}`;
  return <PoForm key={formKey} launch={launch} onClose={onClose} />;
}
