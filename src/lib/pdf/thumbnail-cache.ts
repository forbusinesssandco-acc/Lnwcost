export type ThumbnailShot = { url: string; width: number; height: number };

const cache = new Map<string, ThumbnailShot>();

export function getCachedPdfThumbnail(key: string): ThumbnailShot | undefined {
  return cache.get(key);
}

export function setCachedPdfThumbnail(key: string, shot: ThumbnailShot): void {
  const prev = cache.get(key);
  if (prev && prev.url !== shot.url) URL.revokeObjectURL(prev.url);
  cache.set(key, shot);
}