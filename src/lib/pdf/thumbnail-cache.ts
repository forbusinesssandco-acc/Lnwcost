export type ThumbnailShot = { url: string; width: number; height: number };

const cache = new Map<string, ThumbnailShot>();
const listeners = new Set<() => void>();

export function subscribePdfThumbnailCache(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange);
  return () => {
    listeners.delete(onStoreChange);
  };
}

export function getCachedPdfThumbnail(key: string): ThumbnailShot | undefined {
  return cache.get(key);
}

export function setCachedPdfThumbnail(key: string, shot: ThumbnailShot): void {
  const prev = cache.get(key);
  if (prev?.url === shot.url) return;
  if (prev?.url.startsWith("blob:")) URL.revokeObjectURL(prev.url);
  cache.set(key, shot);
  for (const listener of listeners) listener();
}