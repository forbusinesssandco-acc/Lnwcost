const DEFAULT_SUCCESS_TITLE = "สำเร็จ";

export function successModalCopy(message: string): { title: string; description?: string } {
  const trimmed = message.trim();
  if (!trimmed) return { title: DEFAULT_SUCCESS_TITLE };
  if (trimmed.length > 44 || /[·\n]/.test(trimmed)) {
    return { title: DEFAULT_SUCCESS_TITLE, description: trimmed };
  }
  return { title: trimmed };
}