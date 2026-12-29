"use client";

import { useEffect, useRef, useState } from "react";
import { DismissibleOverlay } from "@/components/dismissible-overlay";
import { LucideGlyph, UiIcons } from "@/components/icons";
import { Button } from "@/components/ui";

async function frameToJpegFile(video: HTMLVideoElement): Promise<File> {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (width < 1 || height < 1) throw new Error("no-frame");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.drawImage(video, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("blob");
  return new File([blob], `bill-${Date.now()}.jpg`, { type: "image/jpeg" });
}

export function CameraCaptureOverlay({
  open,
  onDismiss,
  onCapture,
  onError,
}: {
  open: boolean;
  onDismiss: () => void;
  onCapture: (file: File) => void | Promise<void>;
  onError?: (message: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [shutterBusy, setShutterBusy] = useState(false);
  const [cameraLive, setCameraLive] = useState(false);
  const [frozenPreviewUrl, setFrozenPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (open) queueMicrotask(() => setCameraLive(true));
  }, [open]);

  useEffect(() => {
    return () => {
      if (frozenPreviewUrl) URL.revokeObjectURL(frozenPreviewUrl);
    };
  }, [frozenPreviewUrl]);

  useEffect(() => {
    if (!cameraLive) return;
    let cancelled = false;
    let stream: MediaStream | null = null;

    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          onError?.("เบราว์เซอร์เปิดกล้องไม่ได้ ลองอัปโหลดรูป");
          onDismiss();
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 3840 },
            height: { ideal: 2160 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        if (!cancelled) setReady(true);
      } catch {
        onError?.("เปิดกล้องไม่ได้ อนุญาตกล้องในเบราว์เซอร์แล้วลองใหม่");
        onDismiss();
      }
    })();

    const videoEl = videoRef.current;
    return () => {
      cancelled = true;
      setReady(false);
      stream?.getTracks().forEach((track) => track.stop());
      if (videoEl) videoEl.srcObject = null;
    };
  }, [cameraLive, onDismiss, onError]);

  function clearFrozenPreview() {
    setFrozenPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
  }

  async function shutter() {
    const video = videoRef.current;
    if (!video || !ready || shutterBusy || frozenPreviewUrl) return;
    setShutterBusy(true);
    try {
      const file = await frameToJpegFile(video);
      const previewUrl = URL.createObjectURL(file);
      setFrozenPreviewUrl(previewUrl);
      setCameraLive(false);
      setReady(false);
      await onCapture(file);
      onDismiss();
    } catch {
      clearFrozenPreview();
      setCameraLive(true);
      onError?.("ถ่ายภาพไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setShutterBusy(false);
    }
  }

  return (
    <DismissibleOverlay
      open={open}
      onDismiss={onDismiss}
      onExitComplete={() => {
        if (!open) {
          clearFrozenPreview();
          setCameraLive(false);
          setReady(false);
          setShutterBusy(false);
        }
      }}
      contentClassName="mx-auto w-full max-w-lg"
    >
      <div className="glass-card rounded-3xl p-3 md:p-4">
        <p className="mb-2 text-center text-sm text-muted">
          {frozenPreviewUrl ? "กำลังใช้ภาพที่ถ่ายแล้ว" : "จัดบิลให้อยู่ในกรอบแล้วกดถ่าย"}
        </p>
        <div className="overflow-hidden rounded-2xl bg-ink/90">
          {frozenPreviewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- blob preview from shutter
            <img
              src={frozenPreviewUrl}
              alt=""
              className="aspect-[3/4] w-full bg-ink object-contain md:aspect-video"
            />
          ) : (
            <video
              ref={videoRef}
              className="aspect-[3/4] w-full bg-ink object-contain md:aspect-video"
              playsInline
              autoPlay
              muted
            />
          )}
        </div>
        <div className="mt-3 flex gap-2">
          <Button
            type="button"
            variant="cancel"
            className="min-h-12 flex-1"
            disabled={shutterBusy}
            onClick={onDismiss}
          >
            ยกเลิก
          </Button>
          <Button
            type="button"
            className="min-h-12 flex-1 inline-flex items-center justify-center gap-2"
            disabled={!ready || shutterBusy || Boolean(frozenPreviewUrl)}
            onClick={() => void shutter()}
          >
            <LucideGlyph icon={UiIcons.camera} size={20} />
            {shutterBusy ? "กำลังบันทึก…" : "ถ่าย"}
          </Button>
        </div>
      </div>
    </DismissibleOverlay>
  );
}