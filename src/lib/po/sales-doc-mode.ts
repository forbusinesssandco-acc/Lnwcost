import { SUPPLIER_LABEL } from "@/constants/supplier-display";
import {
  formatBnNumber,
  formatInNumber,
  formatPoNumber,
  formatQtNumber,
  formatRfNumber,
  nextBnSequence,
  nextInSequence,
  nextPoSequence,
  nextQtSequence,
  nextRfSequence,
} from "@/lib/po/number";
import type { IssuedDocKind } from "@/constants/sheets";

export type { IssuedDocKind };

export type SalesDocEditorMode = "po" | "quote" | "tax-invoice" | "billing" | "receipt";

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
  signatureLabels: [string, string, string];
  companySignatureIndex: 0 | 1 | 2;
  issuerContactLabel: string;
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
    signatureLabels: ["ผู้สั่งซื้อ", "ผู้รับสินค้า", "ผู้อนุมัติ"],
    companySignatureIndex: 0,
    issuerContactLabel: "ผู้สั่งซื้อ",
    dueDateLabel: "วันที่กำหนดส่ง",
    sheetSavedNote: "เก็บใน Drive แล้ว · บันทึกใบสั่งซื้อลงชีตแล้ว",
    formatNumber: formatPoNumber,
    nextSequence: nextPoSequence,
  },
  quote: {
    title: "ใบเสนอราคา",
    partyLayout: "sales",
    partySectionTitle: SUPPLIER_LABEL,
    secondaryDateLabel: "วันที่กำหนดส่ง",
    issuedDocKind: "pqt",
    docTitle: "ใบเสนอราคา",
    signatureLabels: ["ผู้เสนอราคา", "ผู้รับใบเสนอราคา", "ผู้อนุมัติ"],
    companySignatureIndex: 0,
    issuerContactLabel: "ผู้เสนอราคา",
    dueDateLabel: "วันที่กำหนดส่ง",
    sheetSavedNote: "เก็บใน Drive แล้ว · บันทึกใบเสนอราคาลงชีตแล้ว",
    formatNumber: formatQtNumber,
    nextSequence: nextQtSequence,
  },
  "tax-invoice": {
    title: "ใบกำกับภาษี/ใบส่งสินค้า",
    partyLayout: "sales",
    partySectionTitle: SUPPLIER_LABEL,
    secondaryDateLabel: "กำหนดชำระเงิน",
    issuedDocKind: "inv",
    docTitle: "ใบกำกับภาษี/ใบส่งสินค้า",
    signatureLabels: ["ผู้รับสินค้า", "ผู้ส่งสินค้า", "ผู้อนุมัติ"],
    companySignatureIndex: 1,
    issuerContactLabel: "พนักงานขาย",
    dueDateLabel: "กำหนดชำระเงิน",
    sheetSavedNote: "เก็บใน Drive แล้ว · บันทึกใบกำกับภาษีลงชีตแล้ว",
    formatNumber: formatInNumber,
    nextSequence: nextInSequence,
  },
  billing: {
    title: "ใบวางบิล/ใบแจ้งหนี้",
    partyLayout: "sales",
    partySectionTitle: SUPPLIER_LABEL,
    secondaryDateLabel: "กำหนดชำระเงิน",
    issuedDocKind: "bn",
    docTitle: "ใบวางบิล/ใบแจ้งหนี้",
    signatureLabels: ["ผู้รับวางบิล", "ผู้วางบิล", "ผู้อนุมัติ"],
    companySignatureIndex: 1,
    issuerContactLabel: "พนักงานขาย",
    dueDateLabel: "กำหนดชำระเงิน",
    sheetSavedNote: "เก็บใน Drive แล้ว · บันทึกใบวางบิลลงชีตแล้ว",
    formatNumber: formatBnNumber,
    nextSequence: nextBnSequence,
  },
  receipt: {
    title: "ใบเสร็จรับเงิน",
    partyLayout: "sales",
    partySectionTitle: SUPPLIER_LABEL,
    secondaryDateLabel: "วันที่รับชำระ",
    issuedDocKind: "rcpt",
    docTitle: "ใบเสร็จรับเงิน",
    signatureLabels: ["ผู้จ่ายเงิน", "ผู้รับเงิน", "ผู้อนุมัติ"],
    companySignatureIndex: 1,
    issuerContactLabel: "พนักงานขาย",
    dueDateLabel: "วันที่รับชำระ",
    sheetSavedNote: "เก็บใน Drive แล้ว · บันทึกใบเสร็จลงชีตแล้ว",
    formatNumber: formatRfNumber,
    nextSequence: nextRfSequence,
  },
};