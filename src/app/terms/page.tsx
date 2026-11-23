import type { Metadata } from "next";
import { brand } from "@/config/brand";
import { GlassTextLink } from "@/components/ui";

export const metadata: Metadata = {
  title: "ข้อกำหนดการใช้งาน",
  description: "ข้อกำหนดแอปเทียบราคาต่อหน่วย (ฉบับร่างภายใน)",
};

export default function Page() {
  return (
    <article className="space-y-4 pt-6 pb-8 text-[1.02rem] leading-7">
      <h1 className="text-2xl font-normal">ข้อกำหนดการใช้งาน</h1>
      <p className="text-sm text-muted">
        ฉบับร่าง ควรให้ผู้มีอำนาจตรวจก่อนเผยแพร่ ไม่ใช่คำแนะนำทางกฎหมาย
      </p>
      <p>
        {brand.name || "แอปนี้"} ช่วยบันทึกและเทียบราคาต่อหน่วยจากเอกสารที่คุณส่ง
        ต้องมีสิทธิ์ Google Sheet และบัญชี Google ที่เชื่อม
      </p>
      <h2 className="text-lg font-normal">การใช้งานที่ยอมรับได้</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>ใช้กับข้อมูลจัดซื้อที่คุณมีสิทธิ์จัดการ</li>
        <li>ไม่ส่งข้อมูลที่ละเมิดสิทธิ์หรือกฎหมาย</li>
        <li>ตรวจราคาต่อหน่วยก่อนซื้อ แอปช่วยลดผิดพลาด ไม่แทนการตัดสินใจของคุณ</li>
      </ul>
      <h2 className="text-lg font-normal">บริการและความพร้อมใช้งาน</h2>
      <p>
        ให้บริการตามสภาพที่เป็นอยู่ อาจปรับหรือหยุดชั่วคราวเพื่อบำรุงรักษา
        Google และคิวบันทึกขึ้นกับเครือข่ายและนโยบายผู้ให้บริการ
      </p>
      <h2 className="text-lg font-normal">ข้อมูลความเป็นส่วนตัว</h2>
      <p>การประมวลผลข้อมูลดูในนโยบายความเป็นส่วนตัว</p>
      <GlassTextLink href="/privacy">นโยบายความเป็นส่วนตัว</GlassTextLink>
    </article>
  );
}