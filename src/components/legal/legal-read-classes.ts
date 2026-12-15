export function legalReadArticleClass(embedded: boolean, className = "") {
  const base = embedded ? "legal-read legal-read--embedded" : "legal-read legal-read--page";
  return className ? `${base} ${className}`.trim() : base;
}