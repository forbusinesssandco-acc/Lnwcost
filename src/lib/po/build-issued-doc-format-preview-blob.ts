import type { IssuedDocKind } from "@/constants/sheets";
import type { CompanyRecord } from "@/lib/companies/store";
import { formatDocNumberFromRule, withDefaultDocNumberRules } from "@/lib/po/doc-number-rules";
import { buildBlankIssuedDocPreviewPdf } from "@/lib/po/blank-preview-pdf";
import { ISSUED_DOC_FORMAT_PREVIEW_DATE } from "@/lib/po/issued-doc-format-preview";
import type { IssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
import { normalizeIssuedDocLayoutId } from "@/lib/po/issued-doc-layouts";
import { loadPoFont } from "@/lib/po/pdf";

export async function buildIssuedDocFormatPreviewBlob(
  company: CompanyRecord,
  kind: IssuedDocKind,
  layoutId: IssuedDocLayoutId,
  fontBytes?: Uint8Array,
): Promise<Blob> {
  const font = fontBytes ?? (await loadPoFont());
  const logo = company.logo ? new Uint8Array(await company.logo.arrayBuffer()) : null;
  const signature = company.signature ? new Uint8Array(await company.signature.arrayBuffer()) : null;
  const promptPayQr = company.promptPayQr ? new Uint8Array(await company.promptPayQr.arrayBuffer()) : null;
  const rules = withDefaultDocNumberRules(company.docNumberRules);
  const sampleNumber = formatDocNumberFromRule(rules[kind], ISSUED_DOC_FORMAT_PREVIEW_DATE, 1) || "";
  const bytes = await buildBlankIssuedDocPreviewPdf(
    company,
    kind,
    sampleNumber,
    ISSUED_DOC_FORMAT_PREVIEW_DATE,
    font,
    logo,
    normalizeIssuedDocLayoutId(layoutId),
    promptPayQr,
    signature,
  );
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy], { type: "application/pdf" });
}