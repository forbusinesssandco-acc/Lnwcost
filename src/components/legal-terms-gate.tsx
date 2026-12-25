"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { useApp } from "@/components/app-state";
import { AppDialogShell } from "@/components/app-dialog-shell";
import { PrivacyProse } from "@/components/legal/privacy-prose";
import { TermsProse } from "@/components/legal/terms-prose";
import { DismissibleOverlay, lnwOverlayPanelDefault, lnwOverlayPanelWide } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { Button, GlassHintIconButton, focusRing } from "@/components/ui";
import { CURRENT_LEGAL_VERSION } from "@/constants/legal";

type LegalReader = "terms" | "privacy" | null;

const legalLinkClass = `text-ink underline decoration-[var(--line)] underline-offset-[3px] hover:decoration-ink ${focusRing} rounded-sm`;

function LegalDocLink({
  children,
  onOpen,
}: {
  children: string;
  onOpen: () => void;
}) {
  return (
    <button type="button" className={legalLinkClass} onClick={onOpen}>
      {children}
    </button>
  );
}

function LegalReaderOverlay({
  open,
  kind,
  onClose,
  onExitComplete,
}: {
  open: boolean;
  kind: Exclude<LegalReader, null>;
  onClose: () => void;
  onExitComplete?: () => void;
}) {
  const title = kind === "terms" ? "ข้อกำหนดการใช้งาน" : "นโยบายความเป็นส่วนตัว";

  return (
    <DismissibleOverlay
      open={open}
      onDismiss={onClose}
      dismissOnEscape
      dismissOnScrim={false}
      zIndexClass="z-[120]"
      contentClassName={`${lnwOverlayPanelWide} max-h-[min(88dvh,calc(100dvh-2rem))]`}
      onExitComplete={onExitComplete}
    >
      <div className="glass-card flex max-h-[min(88dvh,calc(100dvh-2rem))] w-full min-w-0 flex-col gap-3 rounded-3xl px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line)]/55 pb-3">
          <h2 className="text-balance text-base text-ink">{title}</h2>
          <GlassHintIconButton hint="ปิด" ariaLabel="ปิด" onClick={onClose}>
            <LucideGlyph icon={UiIcons.close} size={20} className="text-ink" />
          </GlassHintIconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain lnw-scrollbar-v text-start pr-1">
          {kind === "terms" ? <TermsProse embedded /> : <PrivacyProse embedded />}
        </div>
        <Button type="button" variant="quiet" className="shrink-0" onClick={onClose}>
          ปิด
        </Button>
      </div>
    </DismissibleOverlay>
  );
}

export function LegalTermsGate() {
  const app = useApp();
  const router = useRouter();
  const titleId = useId();
  const descId = useId();
  const checkId = useId();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reader, setReader] = useState<LegalReader>(null);
  const [readerMounted, setReaderMounted] = useState(false);
  const [readerKind, setReaderKind] = useState<Exclude<LegalReader, null>>("terms");

  const open = app.ready && app.signedIn && !app.legalTermsOk;

  useEffect(() => {
    if (!reader) return;
    queueMicrotask(() => {
      setReaderKind(reader);
      setReaderMounted(true);
    });
  }, [reader]);

  useEffect(() => {
    queueMicrotask(() => {
      setChecked(false);
      setError("");
      setReader(null);
    });
  }, [app.accountId, app.legalRequiredVersion]);

  const submit = async () => {
    if (!checked || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/user/terms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: CURRENT_LEGAL_VERSION }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        acceptedVersion?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "บันทึกไม่สำเร็จ");
        return;
      }
      if (data.acceptedVersion) {
        app.confirmLegalTerms(data.acceptedVersion);
      }
      setChecked(false);
      setReader(null);
      await app.refreshSession();
      await app.refreshQueue();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <DismissibleOverlay
        open={open}
        onDismiss={() => {}}
        dismissOnEscape={!reader}
        dismissOnScrim={false}
        zIndexClass="z-[110]"
        contentClassName={lnwOverlayPanelDefault}
      >
        <AppDialogShell
          titleId={titleId}
          descId={descId}
          title="ยอมรับข้อกำหนดและนโยบาย"
          icon={<UiIcons.filePdf className="size-5 text-ink" aria-hidden />}
          description={
            <div className="mx-auto w-full max-w-[19.5rem] text-center text-sm leading-[1.65] text-muted sm:max-w-[22rem]">
              <span className="block text-pretty">ก่อนใช้งาน โปรดอ่าน</span>
              <span className="mt-1 block text-pretty leading-[1.7]">
                <LegalDocLink onOpen={() => setReader("terms")}>ข้อกำหนดการใช้งาน</LegalDocLink>
                {" "}และ{" "}
                <LegalDocLink onOpen={() => setReader("privacy")}>นโยบายความเป็นส่วนตัว</LegalDocLink>
              </span>
            </div>
          }
          descriptionClassName="w-full p-0"
          actions={
            <div className="flex w-full min-w-0 flex-col gap-3">
              <label
                htmlFor={checkId}
                className="flex cursor-pointer items-start gap-3 rounded-2xl px-1 py-1 text-start text-sm leading-relaxed text-ink"
              >
                <input
                  id={checkId}
                  type="checkbox"
                  checked={checked}
                  onChange={(event) => setChecked(event.target.checked)}
                  className="mt-1 size-4 shrink-0 rounded border-[var(--line)]"
                />
                <span>ข้าพเจ้าอ่านและยอมรับข้อกำหนดการใช้งานและนโยบายความเป็นส่วนตัว</span>
              </label>
              {error ? <p className="text-center text-sm text-rose">{error}</p> : null}
              <Button type="button" variant="confirm" disabled={!checked || busy} onClick={() => void submit()}>
                {busy ? "กำลังบันทึก…" : "ยอมรับและดำเนินการต่อ"}
              </Button>
              <Button
                type="button"
                variant="cancel"
                disabled={busy}
                onClick={() => {
                  setError("");
                  void app.logout().then((left) => {
                    if (left) router.replace("/welcome");
                    else setError("ออกจากระบบไม่สำเร็จ ตรวจการเชื่อมต่อแล้วลองอีกครั้ง");
                  });
                }}
              >
                ออกจากระบบ
              </Button>
            </div>
          }
        />
      </DismissibleOverlay>
      {readerMounted ? (
        <LegalReaderOverlay
          open={reader !== null}
          kind={reader ?? readerKind}
          onClose={() => setReader(null)}
          onExitComplete={() => setReaderMounted(false)}
        />
      ) : null}
    </>
  );
}