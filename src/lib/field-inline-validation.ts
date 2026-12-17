/** Join assistive description ids (hint + inline error). */
export function fieldAriaDescribedBy(...ids: Array<string | undefined | false>): string | undefined {
  const joined = ids.filter(Boolean).join(" ");
  return joined || undefined;
}