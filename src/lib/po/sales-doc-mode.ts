import { SUPPLIER_LABEL } from "@/constants/supplier-display";
import {
  formatBnNumber,
  formatDnNumber,
  formatInNumber,
  formatIvNumber,
  formatPoNumber,
  formatQtNumber,
  formatRfNumber,
  nextBnSequence,
  nextDnSequence,
  nextInSequence,
  nextIvSequence,
  nextPoSequence,
  nextQtSequence,
  nextRfSequence,
} from "@/lib/po/number";
import type { IssuedDocKind } from "@/constants/sheets";
import { type IssuedDocSignatureLabels, signatureLabelsForKind } from "@/lib/po/issued-doc-labels";

export type { IssuedDocKind };

export type SalesDocEditorMode =
  | "po"
  | "quote"
  | "tax-invoice"
  | "delivery-note"
  | "invoice"
  | "billing"
  | "receipt";

export function isCustomerSalesMode(mode: SalesDocEditorMode): boolean {
  return mode !== "po";
}

type ModeConfig = {
  title: string;
  partyLayout: "purchase" | "sales";
  partySectionTitle: string;
  secondaryDateLabel: string;
  issuedDocKind: IssuedDocKind;
  docTitle: string;
  signatureLabels: IssuedDocSignatureLabels;
  companySignatureIndex: 0 | 1 | 2;
  issuerContactLabel: string;
  /** ป้ายชื่อผู้ประสานฝั่งลูกค้าในคอลัมน์ขวา PDF — ไม่ใช้「ผู้ติดต่อ」เพื่อไม่สับสนกับฝั่งรับเรื่อง */
  counterpartyContactLabel: string;
  dueDateLabel: string;
  sheetSavedNote: string;
  formatNumber: (isoDate: string, sequence: number) => string;
  nextSequence: (numbers: string[], isoDate: string) => number;
};

export const SALES_DOC_EDITOR: Record<SalesDocEditorMode, ModeConfig> = {
  po: {
    title: "ใบสั่งซื้อ",
    partyLayout: "purchase",
    partySectionTitle: SUPPLIER_LABEL,
    secondaryDateLabel: "วันที่กำหนดส่ง",
    issuedDocKind: "po",
    docTitle: "ใบสั่งซื้อ",
    signatureLabels: signatureLabelsForKind("po"),
    companySignatureIndex: 0,
    issuerContactLabel: "ผู้สั่งซื้อ",
    counterpartyContactLabel: "ผู้ติดต่อ",
    dueDateLabel: "วันที่กำหนดส่ง",
    sheetSavedNote: "เก็บใน Drive แล้ว · บันทึกใบสั่งซื้อลงชีตแล้ว",
    formatNumber: formatPoNumber,
    nextSequence: nextPoSequence,
  },
  quote: {
    title: "ใบเสนอราคา",
    partyLayout: "sales",
    partySectionTitle: "ลูกค้า",
    secondaryDateLabel: "วันที่กำหนดส่ง",
    issuedDocKind: "pqt",
    docTitle: "ใบเสนอราคา",
    signatureLabels: signatureLabelsForKind("pqt"),
    companySignatureIndex: 0,
    issuerContactLabel: "ผู้เสนอราคา",
    counterpartyContactLabel: "ผู้ประสานลูกค้า",
    dueDateLabel: "วันที่กำหนดส่ง",
    sheetSavedNote: "เก็บใน Drive แล้ว · บันทึกใบเสนอราคาลงชีตแล้ว",
    formatNumber: formatQtNumber,
    nextSequence: nextQtSequence,
  },
  "tax-invoice": {
    title: "ใบกำกับภาษี",
    partyLayout: "sales",
    partySectionTitle: "ลูกค้า",
    secondaryDateLabel: "กำหนดชำระเงิน",
    issuedDocKind: "inv",
    docTitle: "ใบกำกับภาษี",
    signatureLabels: signatureLabelsForKind("inv"),
    companySignatureIndex: 1,
    issuerContactLabel: "พนักงานขาย",
    counterpartyContactLabel: "ผู้ประสานลูกค้า",
    dueDateLabel: "กำหนดชำระเงิน",
    sheetSavedNote: "เก็บใน Drive แล้ว · บันทึกใบกำกับภาษีลงชีตแล้ว",
    formatNumber: formatInNumber,
    nextSequence: nextInSequence,
  },
  "delivery-note": {
    title: "ใบส่งสินค้า",
    partyLayout: "sales",
    partySectionTitle: "ลูกค้า",
    secondaryDateLabel: "วันที่ส่งสินค้า",
    issuedDocKind: "dn",
    docTitle: "ใบส่งสินค้า",
    signatureLabels: signatureLabelsForKind("dn"),
    companySignatureIndex: 1,
    issuerContactLabel: "พนักงานขาย",
    counterpartyContactLabel: "ผู้ประสานลูกค้า",
    dueDateLabel: "วันที่ส่งสินค้า",
    sheetSavedNote: "เก็บใน Drive แล้ว · บันทึกใบส่งสินค้าลงชีตแล้ว",
    formatNumber: formatDnNumber,
    nextSequence: nextDnSequence,
  },
  invoice: {
    title: "ใบแจ้งหนี้",
    partyLayout: "sales",
    partySectionTitle: "ลูกค้า",
    secondaryDateLabel: "กำหนดชำระเงิน",
    issuedDocKind: "ivi",
    docTitle: "ใบแจ้งหนี้",
    signatureLabels: signatureLabelsForKind("ivi"),
    companySignatureIndex: 1,
    issuerContactLabel: "พนักงานขาย",
    counterpartyContactLabel: "ผู้ประสานลูกค้า",
    dueDateLabel: "กำหนดชำระเงิน",
    sheetSavedNote: "เก็บใน Drive แล้ว · บันทึกใบแจ้งหนี้ลงชีตแล้ว",
    formatNumber: formatIvNumber,
    nextSequence: nextIvSequence,
  },
  billing: {
    title: "ใบวางบิล",
    partyLayout: "sales",
    partySectionTitle: "ลูกค้า",
    secondaryDateLabel: "กำหนดชำระเงิน",
    issuedDocKind: "bn",
    docTitle: "ใบวางบิล",
    signatureLabels: signatureLabelsForKind("bn"),
    companySignatureIndex: 1,
    issuerContactLabel: "พนักงานขาย",
    counterpartyContactLabel: "ผู้ประสานลูกค้า",
    dueDateLabel: "กำหนดชำระเงิน",
    sheetSavedNote: "เก็บใน Drive แล้ว · บันทึกใบวางบิลลงชีตแล้ว",
    formatNumber: formatBnNumber,
    nextSequence: nextBnSequence,
  },
  receipt: {
    title: "ใบเสร็จรับเงิน",
    partyLayout: "sales",
    partySectionTitle: "ลูกค้า",
    secondaryDateLabel: "วันที่รับชำระ",
    issuedDocKind: "rcpt",
    docTitle: "ใบเสร็จรับเงิน",
    signatureLabels: signatureLabelsForKind("rcpt"),
    companySignatureIndex: 1,
    issuerContactLabel: "พนักงานขาย",
    counterpartyContactLabel: "ผู้ประสานลูกค้า",
    dueDateLabel: "วันที่รับชำระ",
    sheetSavedNote: "เก็บใน Drive แล้ว · บันทึกใบเสร็จลงชีตแล้ว",
    formatNumber: formatRfNumber,
    nextSequence: nextRfSequence,
  },
};