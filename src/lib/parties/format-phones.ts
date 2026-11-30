/** รวมเบอร์สำหรับ PDF/ชีตเมื่อมีมากกว่าหนึ่งหมายเลข */
export function joinPartyPhones(primary: string, alternate?: string): string {
  const parts = [primary, alternate ?? ""].map((value) => value.trim()).filter(Boolean);
  return [...new Set(parts)].join(", ");
}