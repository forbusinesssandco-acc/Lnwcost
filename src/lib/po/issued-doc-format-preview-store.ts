import { ISSUED_FORMAT_PREVIEW_STORE } from "@/lib/offline/db";
import { activeCompanyAccount, openCompanyDb, requireCompanyAccount } from "@/lib/companies/account-db";
import {
  ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV,
  pruneIssuedDocFormatPreviewMemoryCache,
} from "@/lib/po/issued-doc-format-preview";
import { prunePdfThumbnailCache } from "@/lib/pdf/thumbnail-cache";
import type { ThumbnailShot } from "@/lib/pdf/thumbnail-cache";

type IssuedFormatPreviewRecord = {
  id: string;
  pdf?: Blob;
  thumbJpeg?: Blob;
  thumbWidth?: number;
  thumbHeight?: number;
  layoutRev?: string;
};

function recordIsCurrent(row: IssuedFormatPreviewRecord | null | undefined): row is IssuedFormatPreviewRecord {
  return Boolean(row && row.layoutRev === ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV);
}

/** ลบแถว layout เก่าหรือ revision ที่ไม่อยู่ในชุด retain */
export function shouldEvictIssuedFormatPreviewRecord(
  row: IssuedFormatPreviewRecord,
  retainRecordIds: ReadonlySet<string> | undefined,
): boolean {
  if (!recordIsCurrent(row)) return true;
  if (!retainRecordIds || retainRecordIds.size === 0) return false;
  return !retainRecordIds.has(row.id);
}

export async function purgeIssuedFormatPreviewStore(
  retainRecordIds?: ReadonlySet<string>,
): Promise<{ deleted: number; kept: number }> {
  const accountId = requireCompanyAccount();
  const db = await openCompanyDb(accountId);
  const tx = db.transaction(ISSUED_FORMAT_PREVIEW_STORE, "readwrite");
  const store = tx.objectStore(ISSUED_FORMAT_PREVIEW_STORE);
  let deleted = 0;
  let kept = 0;

  await new Promise<void>((resolve, reject) => {
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve();
        return;
      }
      const row = cursor.value as IssuedFormatPreviewRecord;
      if (shouldEvictIssuedFormatPreviewRecord(row, retainRecordIds)) {
        cursor.delete();
        deleted += 1;
      } else {
        kept += 1;
      }
      cursor.continue();
    };
    request.onerror = () => reject(request.error ?? new Error("cursor"));
  });

  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  if (activeCompanyAccount() === accountId && retainRecordIds && retainRecordIds.size > 0) {
    pruneIssuedDocFormatPreviewMemoryCache(retainRecordIds);
    const thumbRetain = new Set<string>();
    for (const id of retainRecordIds) thumbRetain.add(`${id}:p1`);
    prunePdfThumbnailCache(thumbRetain);
  }

  return { deleted, kept };
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readRecord(id: string): Promise<IssuedFormatPreviewRecord | null> {
  const db = await openCompanyDb();
  const row = await requestToPromise(
    db.transaction(ISSUED_FORMAT_PREVIEW_STORE, "readonly").objectStore(ISSUED_FORMAT_PREVIEW_STORE).get(id),
  );
  return row ?? null;
}

async function mergeRecord(patch: IssuedFormatPreviewRecord): Promise<void> {
  const db = await openCompanyDb();
  const tx = db.transaction(ISSUED_FORMAT_PREVIEW_STORE, "readwrite");
  const store = tx.objectStore(ISSUED_FORMAT_PREVIEW_STORE);
  const current = (await requestToPromise(store.get(patch.id))) as IssuedFormatPreviewRecord | undefined;
  store.put({ ...current, ...patch, id: patch.id });
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function issuedFormatPreviewRecordId(thumbOrPdfCacheKey: string): string {
  return thumbOrPdfCacheKey.replace(/:p\d+$/, "");
}

export async function readStoredIssuedFormatPreviewPdf(cacheKey: string): Promise<Blob | null> {
  const row = await readRecord(cacheKey);
  if (!recordIsCurrent(row) || !row.pdf) return null;
  return row.pdf;
}

export function rememberStoredIssuedFormatPreviewPdf(cacheKey: string, pdf: Blob): void {
  void mergeRecord({ id: cacheKey, pdf, layoutRev: ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV }).catch(() => undefined);
}

export async function readStoredIssuedFormatPreviewThumb(thumbCacheKey: string): Promise<ThumbnailShot | null> {
  const row = await readRecord(issuedFormatPreviewRecordId(thumbCacheKey));
  if (!recordIsCurrent(row) || !row.thumbJpeg || !row.thumbWidth || !row.thumbHeight) return null;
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
    layoutRev: ISSUED_DOC_FORMAT_PREVIEW_LAYOUT_REV,
  }).catch(() => undefined);
}
