import { Cookie, FileText, Gauge, RefreshCw, Scale, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { brand } from "@/config/brand";
import { legalReadArticleClass } from "@/components/legal/legal-read-classes";
import { LegalSection } from "@/components/legal/legal-section";
import { LegalToc } from "@/components/legal/legal-toc";

const TERMS_TOC = [
  { id: "terms-service", label: "บริการ" },
  { id: "terms-data", label: "ข้อมูลและความรับผิดชอบ" },
  { id: "terms-availability", label: "ความพร้อมและสิทธิ" },
  { id: "terms-liability", label: "ความรับผิดและการยกเลิก" },
  { id: "terms-cookies", label: "คุกกี้" },
  { id: "terms-privacy", label: "ความเป็นส่วนตัวและการเปลี่ยนแปลง" },
] as const;

export function TermsProse({
  className = "",
  embedded = false,
}: {
  className?: string;
  embedded?: boolean;
}) {
  const appName = brand.name || "แอปนี้";

  return (
    <article className={legalReadArticleClass(embedded, className)}>
      {embedded ? null : (
        <>
          <h1>ข้อกำหนดการใช้งาน</h1>
          <p className="legal-read-meta">อัปเดต ธันวาคม 2569 · ไม่ใช่คำปรึกษาทางกฎหมาย</p>
        </>
      )}

      <p className={embedded ? undefined : "legal-read-lede"}>
        การใช้ {appName} ถือว่ายอมรับข้อกำหนดนี้ หากไม่ยอมรับ โปรดหยุดใช้บริการ
      </p>

      {embedded ? null : <LegalToc items={[...TERMS_TOC]} />}

      <LegalSection id="terms-service" title="บริการ" icon={FileText}>
        <p>
          {appName} ช่วยอ่านบิลและใบเสนอราคา เทียบราคาต่อหน่วย บันทึกลงชีตที่เชื่อม และออกเอกสารไป Drive
          ตามที่ตั้งค่า
        </p>
        <p>
          แอปเป็นเครื่องมือช่วย ไม่ใช่ที่ปรึกษาการซื้อหรือบัญชี
          ต้องใช้บัญชี Google และชีตที่คุณมีสิทธิ์ และอนุญาตให้แอปอ่านและเขียนตามขอบเขตที่เลือก
        </p>
      </LegalSection>

      <LegalSection id="terms-data" title="ข้อมูลและความรับผิดชอบของคุณ" icon={ShieldCheck}>
        <p>
          ข้อมูลจัดซื้อที่อัปโหลด แก้ หรือซิงก์ รวมชีต โฟลเดอร์ Drive และ PDF
          เป็นของคุณหรือองค์กรของคุณ
          คุณรับผิดชอบความถูกต้อง การเก็บ การแชร์ และการใช้ข้อมูลเอง
        </p>
        <ul>
          <li>ใช้เฉพาะข้อมูลที่มีสิทธิ์จัดการ</li>
          <li>ไม่ส่งเนื้อหาที่ละเมิดสิทธิ์ กฎหมาย หรือความลับของผู้อื่น</li>
          <li>ตรวจราคาต่อหน่วยและยอดก่อนซื้อ แอปช่วยลดผิดพลาด แต่ไม่รับประกันผล</li>
          <li>รักษาความปลอดภัยบัญชี Google และอุปกรณ์ที่ล็อกอิน</li>
        </ul>
      </LegalSection>

      <LegalSection id="terms-availability" title="ความพร้อมและสิทธิ" icon={Gauge}>
        <p>
          ให้บริการตามสภาพที่เป็นอยู่ ช่วงทดลองอาจไม่คิดค่าบริการและอาจเปลี่ยนฟีเจอร์
          ขึ้นกับอินเทอร์เน็ต Google และผู้ให้บริการที่แอปเรียก
        </p>
        <p>
          ตัวแอปและซอฟต์แวร์เป็นของผู้ให้บริการ {appName} หรือผู้อนุญาต
          ข้อมูลธุรกิจที่คุณใส่ยังเป็นของคุณ
        </p>
      </LegalSection>

      <LegalSection id="terms-liability" title="ความรับผิดและการยกเลิก" icon={Scale}>
        <p>
          ผู้ให้บริการไม่รับผิดต่อความเสียหายจากการตัดสินใจจัดซื้อ ข้อผิดพลาดจากคุณหรือ OCR
          การตั้งค่า Google หรือเหตุสุดวิสัย ภายใต้กฎหมายที่บังคับ
        </p>
        <p>
          ความรับผิดจำกัดเท่าค่าบริการที่จ่ายในช่วงเกิดเหตุ
          หรือตามกฎหมายท้องถิ่นหากยังไม่เก็บค่าบริการ
          คุณหยุดใช้ได้ทุกเมื่อโดยออกจากระบบและเพิกถอนสิทธิ์ Google
          ผู้ให้บริการอาจระงับการเข้าถึงหากใช้ผิดข้อกำหนดหรือเป็นอันตราย
        </p>
      </LegalSection>

      <LegalSection id="terms-cookies" title="คุกกี้" icon={Cookie}>
        <p>
          การใช้ {appName} ต้องยอมรับคุกกี้ที่จำเป็นต่อการล็อกอิน สลับบัญชี และบันทึกการยอมรับข้อกำหนด
          ไม่มีคุกกี้โฆษณาหรือติดตามข้ามเว็บ
        </p>
        <p>
          รายการ ระยะเวลา และวิธีลบอยู่ใน{" "}
          {embedded ? (
            <>นโยบายความเป็นส่วนตัว</>
          ) : (
            <Link href="/privacy" className="legal-read-inline-link">
              นโยบายความเป็นส่วนตัว
            </Link>
          )}{" "}
          หากเบราว์เซอร์ปิดกั้นคุกกี้เหล่านี้ บริการหลักใช้ไม่ได้
        </p>
      </LegalSection>

      <LegalSection id="terms-privacy" title="ความเป็นส่วนตัวและการเปลี่ยนแปลง" icon={RefreshCw}>
        <p>
          การประมวลผลข้อมูลอยู่ใน{" "}
          {embedded ? (
            <>นโยบายความเป็นส่วนตัว</>
          ) : (
            <Link href="/privacy" className="legal-read-inline-link">
              นโยบายความเป็นส่วนตัว
            </Link>
          )}
        </p>
        <p>
          อาจปรับข้อกำหนดเมื่อบริการเปลี่ยน
          การใช้ต่อหลังเผยแพร่เวอร์ชันใหม่ถือว่ายอมรับข้อกำหนดที่แก้แล้ว
        </p>
      </LegalSection>
    </article>
  );
}