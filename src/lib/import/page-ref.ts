import type { HeaderPage } from "@/lib/import/column-map";

export function prefixPageId(fileIndex: number, localId: string): string {
  return `f${fileIndex}:${localId}`;
}

export function parsePageRef(pageId: string): { fileIndex: number; localId: string } {
  const match = /^f(\d+):(.+)$/.exec(pageId);
  if (match) return { fileIndex: Number(match[1]), localId: match[2]! };
  return { fileIndex: 0, localId: pageId };
}

export function prefixPages(pages: HeaderPage[], fileIndex: number, fileName: string): HeaderPage[] {
  const stem = fileName.replace(/\.[^.]+$/, "") || fileName;
  return pages.map((page) => ({
    ...page,
    id: prefixPageId(fileIndex, page.id),
    title: `${stem} · ${page.title}`,
  }));
}