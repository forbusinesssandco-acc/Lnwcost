import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { GlassTextLink } from "@/components/ui";

export const metadata: Metadata = {
  title: "ข้อกำหนดการใช้งาน",
  description: "ข้อกำหนดการใช้งานแอปเทียบราคาต่อหน่วย (ฉบับร่างสำหรับตรวจสอบภายใน)",
};

export default function Page() {
  return (
    <article className="space-y-4 pt-6 pb-8 text-[1.02rem] leading-7">
      <h1 className="text-2xl font-normal">ข้อกำหนดการใช้งาน</h1>
      <p className="text-sm text-muted">
        ฉบับร่าง — ควรให้ผู้มีอำนาจตรวจสอบก่อนเผยแพร่สาธารณะ เนื้อหานี้ไม่ใช่คำแนะนำทางกฎหมาย
      </p>
      <p>
        {brand.name || "แอปนี้"} เป็นเครื่องมือช่วยบันทึกและเทียบราคาต่อหน่วยจากเอกสารที่คุณเลือกส่ง
        คุณต้องมีสิทธิ์เข้าถึง Google Sheet และบัญชี Google ที่เชื่อมต่อ
      </p>
      <h2 className="text-lg font-normal">การใช้งานที่ยอมรับได้</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>ใช้กับข้อมูลจัดซื้อขององค์กรหรือส่วนตัวที่คุณมีสิทธิ์จัดการ</li>
        <li>ไม่ส่งข้อมูลที่ละเมิดสิทธิ์ของบุคคลที่สามหรือละเมิดกฎหมาย</li>
        <li>ตรวจสอบผลคำนวณราคาต่อหน่วยก่อนตัดสินใจซื้อ — แอปช่วยลดข้อผิดพลาด ไม่แทนที่ความรับผิดชอบในการตัดสินใจ</li>
      </ul>
      <h2 className="text-lg font-normal">บริการและความพร้อมใช้งาน</h2>
      <p>
        แอปให้บริการตามสภาพที่เป็นอยู่ อาจมีการปรับปรุงหรือหยุดชั่วคราวเพื่อบำรุงรักษา
        การเชื่อมต่อ Google และคิวซิงก์ขึ้นกับเครือข่ายและนโยบายของผู้ให้บริการบุคคลที่สาม
      </p>
      <h2 className="text-lg font-normal">ข้อมูลความเป็นส่วนตัว</h2>
      <p>การประมวลผลข้อมูลอธิบายในหน้านโยบายความเป็นส่วนตัวด้านล่าง</p>
      <GlassTextLink href="/privacy">นโยบายความเป็นส่วนตัว</GlassTextLink>
    </article>
  );
}