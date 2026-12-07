import { ISSUED_FORMAT_PREVIEW_STORE, openAppDb } from "@/lib/offline/db";
import type { ThumbnailShot } from "@/lib/pdf/thumbnail-cache";

type IssuedFormatPreviewRecord = {
  id: string;
  pdf?: Blob;
  thumbJpeg?: Blob;
  thumbWidth?: number;
  thumbHeight?: number;
};

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readRecord(id: string): Promise<IssuedFormatPreviewRecord | null> {
  const db = await openAppDb();
  const row = await requestToPromise(
    db.transaction(ISSUED_FORMAT_PREVIEW_STORE, "readonly").objectStore(ISSUED_FORMAT_PREVIEW_STORE).get(id),
  );
  db.close();
  return row ?? null;
}

async function mergeRecord(patch: IssuedFormatPreviewRecord): Promise<void> {
  const db = await openAppDb();
  const tx = db.transaction(ISSUED_FORMAT_PREVIEW_STORE, "readwrite");
  const store = tx.objectStore(ISSUED_FORMAT_PREVIEW_STORE);
  const current = (await requestToPromise(store.get(patch.id))) as IssuedFormatPreviewRecord | undefined;
  store.put({ ...current, ...patch, id: patch.id });
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function issuedFormatPreviewRecordId(thumbOrPdfCacheKey: string): string {
  return thumbOrPdfCacheKey.replace(/:p\d+$/, "");
}

export async function readStoredIssuedFormatPreviewPdf(cacheKey: string): Promise<Blob | null> {
  const row = await readRecord(cacheKey);
  return row?.pdf ?? null;
}

export function rememberStoredIssuedFormatPreviewPdf(cacheKey: string, pdf: Blob): void {
  void mergeRecord({ id: cacheKey, pdf }).catch(() => undefined);
}

export async function readStoredIssuedFormatPreviewThumb(thumbCacheKey: string): Promise<ThumbnailShot | null> {
  const row = await readRecord(issuedFormatPreviewRecordId(thumbCacheKey));
  if (!row?.thumbJpeg || !row.thumbWidth || !row.thumbHeight) return null;
  return {
    url: URL.createObjectURL(row.thumbJpeg),
    width: row.thumbWidth,
    height: row.thumbHeight,
  };
}

export function rememberStoredIssuedFormatPreviewThumb(thumbCacheKey: string, shot: ThumbnailShot, jpeg: Blob): void {
  void mergeRecord({
    id: issuedFormatPreviewRecordId(thumbCacheKey),
    thumbJpeg: jpeg,
    thumbWidth: shot.width,
    thumbHeight: shot.height,
  }).catch(() => undefined);
}