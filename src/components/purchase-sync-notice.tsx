import { ChevronEnd } from "@/components/icons";
import { focusRing } from "@/components/ui";

export function PurchaseSyncNoticeBody({
  poNumber,
  seller,
  scopeLabel,
  folderUrl,
  pdfsOk,
  hasQuote,
}: {
  poNumber: string;
  seller: string;
  scopeLabel: string;
  folderUrl: string;
  pdfsOk: boolean;
  hasQuote: boolean;
}) {
  const scope =
    scopeLabel === "ทั้งใบ" ? "ซื้อทั้งใบ" : scopeLabel.endsWith("รายการ") ? `เลือก ${scopeLabel}` : scopeLabel;

  return (
    <div className="flex w-full flex-col gap-3.5">
      <dl className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-muted">เลข PO</dt>
          <dd className="text-right text-ink">{poNumber}</dd>
        </div>
        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-muted">ผู้ขาย</dt>
          <dd className="min-w-0 text-right text-ink text-pretty">{seller}</dd>
        </div>
        <div className="flex items-start justify-between gap-3">
          <dt className="shrink-0 text-muted">ขอบเขต</dt>
          <dd className="text-right text-ink">{scope}</dd>
        </div>
      </dl>
      <a
        href={folderUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`glass-btn glass-btn-quiet spring flex min-h-11 w-full items-center justify-between gap-3 rounded-[1.25rem] px-4 text-sm text-ink touch-manipulation ${focusRing}`}
      >
        <span>เปิดโฟลเดอร์ใน Drive</span>
        <ChevronEnd />
      </a>
      <ul className="flex flex-col gap-1.5 text-sm leading-relaxed text-muted">
        <li>{pdfsOk ? "ใบสั่งซื้อและใบยืนยันอัปโหลดครบแล้ว" : "ไฟล์ PDF บางส่วนอัปโหลดไม่สำเร็จ"}</li>
        <li>{hasQuote ? "มีไฟล์ใบเสนอราคาในโฟลเดอร์" : "ไม่มีไฟล์ใบเสนอราคาในโฟลเดอร์"}</li>
      </ul>
    </div>
  );
}