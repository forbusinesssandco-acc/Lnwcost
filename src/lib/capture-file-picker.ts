export function selectedFiles(list: FileList | null): File[] {
  if (!list || list.length === 0) return [];
  return Array.from(list);
}