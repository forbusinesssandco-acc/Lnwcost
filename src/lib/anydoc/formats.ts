import { formatFromExtension, type Format } from "@firecrawl/anydoc";

export function anydocFormatFromFileName(fileName: string): Format | null {
  const match = /\.([^.]+)$/i.exec(fileName.trim());
  if (!match) return null;
  return formatFromExtension(match[1]);
}