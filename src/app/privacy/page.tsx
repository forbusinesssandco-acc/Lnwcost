import type { Metadata } from "next";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "นโยบายความเป็นส่วนตัว",
  description: "บิล ใบเสนอราคา และ Google Sheet ที่แอปประมวลผล",
};

export default function Page() {
  return (
    <article className="space-y-4 pt-6 pb-8 text-[1.02rem] leading-7">
      <h1 className="text-2xl font-normal">นโยบายความเป็นส่วนตัว</h1>
      <p>
        {brand.name} เทียบราคาต่อหน่วยจากบิลและใบเสนอราคา ข้อมูลหลักอยู่ที่ Google Sheet ของคุณ
        แอปไม่เก็บสำเนาถาวรของเอกสารเป็นฐานข้อมูลแยก
      </p>
      <h2 className="text-lg font-normal">ข้อมูลที่ประมวลผล</h2>
      <p>
        รายการสินค้า จำนวน หน่วย ราคา ภาษี ส่วนลด ของแถม ชื่อซัพพลายเออร์ และรหัสบัญชี Google ที่ล็อกอิน
        อีเมลแสดงในแอปเท่านั้น ไม่เขียนลงชีต
      </p>
      <h2 className="text-lg font-normal">รูปบิล</h2>
      <p>
        รูปอ่านในหน่วยความจำเซิร์ฟเวอร์เมื่อเปิดสวิตช์ AI แล้วส่งรูป ไม่บันทึกรูปลงดิสก์หลังอ่านเสร็จ
        PDF, Excel และ CSV แปลงด้วยโปรแกรม ไม่ส่งให้ AI
      </p>
      <h2 className="text-lg font-normal">การคำนวณราคา</h2>
      <p>ราคาต่อหน่วยคำนวณด้วยโปรแกรมตามสูตร ไม่ให้ AI คิดเลข และไม่นำข้อมูลไปฝึกโมเดล</p>
      <h2 className="text-lg font-normal">สิทธิ์ของคุณ</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>ดูเอกสารในชีตและส่งออก Excel</li>
        <li>แก้แล้วบันทึกซ้ำ แถวเดิมอัปเดตตามรหัสเอกสาร</li>
        <li>ลบแถวที่บัญชีคุณเป็นผู้บันทึก</li>
        <li>ออกจากระบบแล้วเพิกถอนสิทธิ์แอปได้ที่ความปลอดภัยบัญชี Google</li>
        <li>ลบคิวในเครื่องได้โดยไม่แตะชีต</li>
      </ul>
      <h2 className="text-lg font-normal">ระยะเวลาเก็บข้อมูล</h2>
      <p>
        เซิร์ฟเวอร์ไม่เก็บรูปและสำเนาบิลหลังจบคำขอ บันทึกระบบมีแค่รหัสคำขอ เส้นทาง และสถานะ
        ไม่มีชื่อ ราคา หรือเนื้อหาเอกสาร คิวในเบราว์เซอร์อยู่จนลบหรือบันทึกสำเร็จ
      </p>
    </article>
  );
}