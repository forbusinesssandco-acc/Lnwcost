export const ISSUED_DOC_KIND_LABEL: Record<string, string> = {
  po: "ใบสั่งซื้อ",
  pqt: "ใบเสนอราคา",
  inv: "ใบกำกับภาษี/ใบส่งสินค้า",
  bn: "ใบวางบิล/ใบแจ้งหนี้",
  rcpt: "ใบเสร็จรับเงิน",
};

export function issuedDocKindLabel(kind: string): string {
  return ISSUED_DOC_KIND_LABEL[kind] ?? kind;
}