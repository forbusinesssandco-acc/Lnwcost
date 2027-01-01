/** Sheet booleans are stored as TRUE/FALSE; Google may also return true/false. */
export function sheetFlagTrue(value: string | undefined): boolean {
  return (value ?? "").trim().toLowerCase() === "true";
}
