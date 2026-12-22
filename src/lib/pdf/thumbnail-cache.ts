export type ThumbnailShot = { url: string; width: number; height: number };

const cache = new Map<string, ThumbnailShot>();

export function getCachedPdfThumbnail(key: string): ThumbnailShot | undefined {
  return cache.get(key);
}

export function setCachedPdfThumbnail(key: string, shot: ThumbnailShot): void {
  const prev = cache.get(key);
  if (prev?.url === shot.url) return;
  if (prev?.url.startsWith("blob:")) URL.revokeObjectURL(prev.url);
  cache.set(key, shot);
}

export function prunePdfThumbnailCache(retainKeys: ReadonlySet<string>): void {
  for (const key of cache.keys()) {
    if (retainKeys.has(key)) continue;
    const prev = cache.get(key);
    if (prev?.url.startsWith("blob:")) URL.revokeObjectURL(prev.url);
    cache.delete(key);
  }
}