import type { PricingResult } from "@/lib/pricing-engine";
import { formatBaht } from "@/utils/format";

export function issueMessages(result: PricingResult): string[] {
  return result.issues.map((issue) => {
    if (issue === "total_mismatch") {
      const gap = formatBaht(result.difference.replace("-", ""));
      const direction = result.difference.startsWith("-") ? "ต่ำกว่า" : "สูงกว่า";
      return `ยอดที่คำนวณได้${direction}ยอดบิล ${gap} บาท แก้รายการ ราคา ภาษี หรือของแถมในหน้านี้ก่อนซิงก์ ระบบจะยังไม่เขียนลงชีต`;
    }
    if (issue === "discount_exceeds_subtotal") return "ส่วนลดท้ายบิลมากกว่าราคาสินค้า ปรับส่วนลดหรือรายการก่อนซิงก์";
    if (issue === "zero_effective_quantity") return "มีรายการที่มียอดเงินแต่จำนวนรวมเป็นศูนย์";
    if (issue === "empty_document") return "ยังไม่มีรายการที่มียอดเงิน";
    if (issue === "missing_amount") return "มีรายการที่ยังไม่มีจำนวนเงิน";
    if (issue === "invalid_number") return "มีตัวเลขที่อ่านไม่ได้";
    return "ของแถมคนละหน่วยกับสินค้าที่จะรวม เลือกแถวหรือแก้หน่วยก่อนซิงก์";
  });
}
