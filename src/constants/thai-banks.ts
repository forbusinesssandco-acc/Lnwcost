/** Logos from https://github.com/casperstack/thai-banks-logo (public/thai-banks). */

export type ThaiBank = {
  name: string;
  code: string;
  icon: string;
  aliases: string[];
};

export const THAI_BANKS: ThaiBank[] = [
  { name: "ธนาคารกสิกรไทย", code: "KBANK", icon: "/thai-banks/KBANK.png", aliases: ["กสิกร"] },
  { name: "ธนาคารไทยพาณิชย์", code: "SCB", icon: "/thai-banks/SCB.png", aliases: ["ไทยพาณิชย์"] },
  { name: "ธนาคารกรุงไทย", code: "KTB", icon: "/thai-banks/KTB.png", aliases: ["กรุงไทย"] },
  { name: "ธนาคารกรุงเทพ", code: "BBL", icon: "/thai-banks/BBL.png", aliases: ["กรุงเทพ"] },
  { name: "ธนาคารกรุงศรีอยุธยา", code: "BAY", icon: "/thai-banks/BAY.png", aliases: ["กรุงศรี"] },
  { name: "ธนาคารทีเอ็มบีธนชาต", code: "TTB", icon: "/thai-banks/TTB.png", aliases: ["ทหารไทย", "ธนชาต", "ttb", "ทีเอ็มบี"] },
  { name: "ธนาคารยูโอบี", code: "UOB", icon: "/thai-banks/UOB.png", aliases: ["ยูโอบี", "uob"] },
  { name: "ธนาคารเกียรตินาคินภัทร", code: "KKP", icon: "/thai-banks/KKP.png", aliases: ["เกียรตินาคิน", "kkp"] },
  { name: "ธนาคารออมสิน", code: "GSB", icon: "/thai-banks/GSB.png", aliases: ["ออมสิน"] },
  { name: "ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร", code: "BAAC", icon: "/thai-banks/BAAC.png", aliases: ["ธ.ก.ส.", "ธกส"] },
  { name: "ธนาคารซีไอเอ็มบี", code: "CIMB", icon: "/thai-banks/CIMB.png", aliases: ["ซีไอเอ็มบี", "cimb"] },
  { name: "ธนาคารซิตี้แบงก์", code: "CITI", icon: "/thai-banks/CITI.png", aliases: ["ซิตี้", "citi"] },
  { name: "ธนาคารอาคารสงเคราะห์", code: "GHB", icon: "/thai-banks/GHB.png", aliases: ["อาคารสงเคราะห์", "ธ.อ.ส.", "ธอส"] },
  { name: "ธนาคารเอชเอสบีซี", code: "HSBC", icon: "/thai-banks/HSBC.png", aliases: ["เอชเอสบีซี", "hsbc"] },
  { name: "ธนาคารอิสลามแห่งประเทศไทย", code: "IBANK", icon: "/thai-banks/IBANK.png", aliases: ["อิสลาม"] },
  { name: "ธนาคารไอซีบีซี", code: "ICBC", icon: "/thai-banks/ICBC.png", aliases: ["ไอซีบีซี", "icbc"] },
  { name: "ธนาคารแลนด์ แอนด์ เฮ้าส์", code: "LHB", icon: "/thai-banks/LHB.png", aliases: ["แลนด์"] },
  { name: "ธนาคารไทยเครดิต", code: "TCRB", icon: "/thai-banks/TCRB.png", aliases: ["ไทยเครดิต"] },
  { name: "ธนาคารทิสโก้", code: "TISCO", icon: "/thai-banks/TISCO.png", aliases: ["ทิสโก้"] },
];

export function matchThaiBank(value: string): ThaiBank | undefined {
  const raw = value.trim();
  if (!raw) return undefined;
  const folded = raw.toLowerCase();
  const byName = THAI_BANKS.find((bank) => bank.name === raw || bank.code.toLowerCase() === folded);
  if (byName) return byName;
  return THAI_BANKS.find((bank) => bank.aliases.some((alias) => folded.includes(alias.toLowerCase())));
}
