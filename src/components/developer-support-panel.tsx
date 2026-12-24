"use client";

import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { DismissibleOverlay, lnwOverlayPanelFit } from "@/components/dismissible-overlay";
import { lnwSpringLayout } from "@/components/motion-provider";
import { LineSupportIcon, LucideGlyph, UiIcons } from "@/components/icons";
import { GlassHint, GlassHintTruncated } from "@/components/glass-hint";
import { GlassHintIconButton } from "@/components/ui";
import { focusRing } from "@/components/ui-surface";
import { support } from "@/config/support";

type CopyPhase = "idle" | "check" | "revert";

function SupportCopyIcon({ phase }: { phase: CopyPhase }) {
  const checkVisible = phase === "check";
  const showCheck = phase === "check" || phase === "revert";
  return (
    <span className="relative inline-flex size-4 items-center justify-center" aria-hidden>
      <LucideGlyph
        icon={UiIcons.copy}
        size={16}
        className={`absolute text-muted transition-opacity duration-[850ms] ease-in-out motion-reduce:transition-none ${
          showCheck && checkVisible ? "opacity-0" : "opacity-100"
        }`}
      />
      <LucideGlyph
        icon={UiIcons.check}
        size={16}
        className={`absolute text-ok transition-opacity duration-[850ms] ease-in-out motion-reduce:transition-none ${
          checkVisible ? "opacity-100" : "opacity-0"
        }`}
      />
    </span>
  );
}

function SupportLineIdRow({ lineId }: { lineId: string }) {
  const [lineOpen, setLineOpen] = useState(false);
  const lineTitleId = useId();
  const [copyPhase, setCopyPhase] = useState<CopyPhase>("idle");
  const copyTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    return () => {
      copyTimersRef.current.forEach((timer) => clearTimeout(timer));
    };
  }, []);

  const copyLineId = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(lineId);
      copyTimersRef.current.forEach((timer) => clearTimeout(timer));
      copyTimersRef.current = [];
      setCopyPhase("check");
      copyTimersRef.current.push(
        setTimeout(() => setCopyPhase("revert"), 1750),
        setTimeout(() => setCopyPhase("idle"), 3000),
      );
    } catch {
      /* clipboard blocked */
    }
  }, [lineId]);

  const copied = copyPhase !== "idle";

  return (
    <>
      <div className="shell-rail-line-id flex min-h-9 items-center rounded-xl border border-[var(--line)]/50 bg-canvas/80 px-1.5 max-md:grid max-md:grid-cols-3">
        <div className="z-10 flex w-8 shrink-0 justify-start max-md:col-start-1 max-md:row-start-1">
          <GlassHint hint="ติดต่อผ่านไลน์">
            <button
              type="button"
              onClick={() => setLineOpen(true)}
              className={`shell-rail-line-open glass-btn glass-btn-ghost spring flex size-8 items-center justify-center rounded-lg touch-manipulation ${focusRing}`}
              aria-label="ติดต่อ สอบถามผ่านไลน์"
              aria-haspopup="dialog"
              aria-expanded={lineOpen}
            >
              <LineSupportIcon size={20} />
            </button>
          </GlassHint>
        </div>
        <GlassHintTruncated
          text={lineId}
          className="block min-w-0 truncate px-1 text-center text-[0.6875rem] text-ink max-md:max-w-full"
          wrapperClassName="min-w-0 flex-1 max-md:pointer-events-none max-md:col-span-3 max-md:col-start-1 max-md:row-start-1 max-md:z-0 max-md:flex max-md:min-h-9 max-md:w-full max-md:flex-none max-md:items-center max-md:justify-center max-md:justify-self-stretch max-md:px-9"
        />
        <GlassHint
          hint="คัดลอกไอดีไลน์"
          wrapperClassName="z-10 shrink-0 max-md:col-start-3 max-md:row-start-1 max-md:justify-self-end"
        >
          <button
            type="button"
            onClick={() => void copyLineId()}
            className={`shell-rail-line-id-copy glass-btn glass-btn-ghost spring flex size-8 shrink-0 items-center justify-center rounded-lg touch-manipulation ${focusRing}`}
            aria-label={copied ? "คัดลอกไอดีไลน์แล้ว" : `คัดลอกไอดีไลน์ ${lineId}`}
          >
            <SupportCopyIcon phase={copyPhase} />
          </button>
        </GlassHint>
      </div>
      <DismissibleOverlay
        open={lineOpen}
        onDismiss={() => setLineOpen(false)}
        contentClassName={lnwOverlayPanelFit}
        reserveMobileNav={false}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={lineTitleId}
          className="glass-card max-w-[min(22rem,calc(100vw-1rem))] rounded-3xl p-3 sm:p-4"
        >
          <header className="mb-2 flex items-center justify-between gap-3">
            <h2 id={lineTitleId} className="font-normal">
              ติดต่อ สอบถาม
            </h2>
            <GlassHintIconButton hint="ปิด" ariaLabel="ปิด" onClick={() => setLineOpen(false)}>
              <LucideGlyph icon={UiIcons.close} size={20} className="text-ink" />
            </GlassHintIconButton>
          </header>
          {/* eslint-disable-next-line @next/next/no-img-element -- static QR from /public */}
          <img
            src={support.lineQrSrc}
            alt={`QR LINE ${lineId}`}
            width={352}
            height={352}
            className="mx-auto max-h-[min(70dvh,28rem)] w-full rounded-2xl border border-[var(--line)]/40 bg-canvas object-contain"
            decoding="async"
          />
          <p className="mt-2 text-center text-xs text-muted">
            สแกน QR เพื่อแอดไลน์ หรือคัดลอกไอดี {lineId}
          </p>
        </div>
      </DismissibleOverlay>
    </>
  );
}

function SupportPromptPayQr() {
  const [open, setOpen] = useState(false);
  const src = support.promptPayQrSrc;
  const alt = "QR PromptPay สำหรับสนับสนุนนักพัฒนา";

  return (
    <>
      <GlassHint hint="ขยาย QR PromptPay" wrapperClassName="mt-1.5 w-full">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`shell-rail-qr-thumb glass-btn glass-btn-ghost spring flex w-full justify-center rounded-xl p-0 touch-manipulation ${focusRing}`}
          aria-label={`ขยาย${alt}`}
          aria-haspopup="dialog"
          aria-expanded={open}
        >
        {/* eslint-disable-next-line @next/next/no-img-element -- static QR from /public */}
        <img
          src={src}
          alt=""
          width={136}
          height={170}
          className="pointer-events-none max-h-[8rem] w-full rounded-xl border border-[var(--line)]/40 bg-canvas object-contain"
          loading="lazy"
          decoding="async"
        />
        </button>
      </GlassHint>
      <DismissibleOverlay
        open={open}
        onDismiss={() => setOpen(false)}
        contentClassName={lnwOverlayPanelFit}
        reserveMobileNav={false}
      >
        <div className="glass-card max-w-[min(22rem,calc(100vw-1rem))] rounded-3xl p-3 sm:p-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- static QR from /public */}
          <img
            src={src}
            alt={alt}
            width={352}
            height={440}
            className="mx-auto max-h-[min(70dvh,28rem)] w-full object-contain"
            decoding="async"
          />
        </div>
      </DismissibleOverlay>
    </>
  );
}

export function DeveloperSupportPanel({
  className = "",
  collapsible = false,
}: {
  className?: string;
  collapsible?: boolean;
}) {
  const lineId = support.lineId;
  const [expanded, setExpanded] = useState(!collapsible);
  const reduceMotion = useReducedMotion();
  const contentId = useId();
  const label = "สนับสนุนผู้พัฒนา";
  const labelClass = "text-center text-xs text-muted";
  const supportBody = (
    <>
      <SupportPromptPayQr />
      {lineId ? (
        <div className="shell-rail-support-foot mt-auto pt-1.5">
          <SupportLineIdRow lineId={lineId} />
        </div>
      ) : null}
    </>
  );

  return (
    <div className={className}>
      {collapsible ? (
        <button
          type="button"
          className={`shell-rail-support-toggle flex w-full items-center justify-center gap-1 rounded-lg py-0.5 touch-manipulation ${focusRing}`}
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => setExpanded((open) => !open)}
        >
          <span className={labelClass}>{label}</span>
          <m.span
            className="inline-flex shrink-0 text-muted"
            aria-hidden
            animate={{ rotate: expanded ? 180 : 0 }}
            transition={reduceMotion ? { duration: 0 } : lnwSpringLayout}
          >
            <LucideGlyph icon={UiIcons.chevronDown} size={14} />
          </m.span>
        </button>
      ) : (
        <p className={labelClass}>{label}</p>
      )}
      {collapsible ? (
        <AnimatePresence initial={false}>
          {expanded ? (
            <m.div
              key="shell-rail-support-body"
              id={contentId}
              className="shell-rail-support-body overflow-clip"
              initial={reduceMotion ? false : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={reduceMotion ? { duration: 0 } : lnwSpringLayout}
            >
              <div className="min-h-0">{supportBody}</div>
            </m.div>
          ) : null}
        </AnimatePresence>
      ) : (
        <div className="shell-rail-support-body">{supportBody}</div>
      )}
    </div>
  );
}