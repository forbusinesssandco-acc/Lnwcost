import type { PricingResult } from "@/lib/pricing-engine";
import { formatBaht } from "@/utils/format";

export function issueMessages(result: PricingResult): string[] {
  return result.issues.map((issue) => {
    if (issue === "total_mismatch") {
      const gap = formatBaht(result.difference.replace("-", ""));
      const direction = result.difference.startsWith("-") ? "ต่ำกว่า" : "สูงกว่า";
      return `ยอดคำนวณ${direction}บิล ${gap} บาท บันทึกรายการสินค้าได้ตามที่อ่านได้`;
    }
    if (issue === "discount_exceeds_subtotal") return "ส่วนลดท้ายบิลเกินราคาสินค้า ปรับก่อนบันทึก";
    if (issue === "zero_effective_quantity") return "มีรายการมียอดเงินแต่จำนวนเป็นศูนย์";
    if (issue === "empty_document") return "ยังไม่มีรายการมียอดเงิน";
    if (issue === "missing_amount") return "มีรายการที่ยังไม่มีจำนวนเงิน";
    if (issue === "invalid_number") return "มีตัวเลขอ่านไม่ได้";
    return "ของแถมคนละหน่วยกับสินค้าที่รวม แก้หน่วยก่อนบันทึก";
  });
}
