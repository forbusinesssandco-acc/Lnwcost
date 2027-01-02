import {
  Cloud,
  Cookie,
  Database,
  HardDrive,
  RefreshCw,
  Scale,
  ServerOff,
  ShieldCheck,
} from "lucide-react";
import { brand } from "@/config/brand";
import { legalReadArticleClass } from "@/components/legal/legal-read-classes";
import { LegalSection } from "@/components/legal/legal-section";
import { LegalToc } from "@/components/legal/legal-toc";

const PRIVACY_TOC = [
  { id: "privacy-ownership", label: "ข้อมูลเป็นของคุณ" },
  { id: "privacy-processed", label: "ข้อมูลที่ประมวลผล" },
  { id: "privacy-storage", label: "ที่เก็บข้อมูล" },
  { id: "privacy-google", label: "Google และการอ่านเอกสาร" },
  { id: "privacy-cookies", label: "คุกกี้และเบราว์เซอร์" },
  { id: "privacy-server", label: "สิ่งที่เซิร์ฟเวอร์ไม่เก็บ" },
  { id: "privacy-rights", label: "สิทธิและความรับผิดชอบ" },
  { id: "privacy-changes", label: "การเปลี่ยนแปลงนโยบาย" },
] as const;

export function PrivacyProse({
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
          <h1>นโยบายความเป็นส่วนตัว</h1>
          <p className="legal-read-meta">อัปเดต ธันวาคม 2569</p>
        </>
      )}

      <p className={embedded ? undefined : "legal-read-lede"}>
        {appName} อ่านบิลและใบเสนอราคา เทียบราคาต่อหน่วย และบันทึกลงชีตที่คุณเชื่อม
        นโยบายนี้ใช้กับผู้ใช้ทุกประเทศ
      </p>

      {embedded ? null : <LegalToc items={[...PRIVACY_TOC]} />}

      <LegalSection id="privacy-ownership" title="ข้อมูลเป็นของคุณ" icon={ShieldCheck}>
        <p>
          รายการ ราคา ซัพพลายเออร์ เอกสารที่ออกเอง และไฟล์ใน Drive ที่คุณเลือก เป็นของคุณหรือองค์กรของคุณ
          แอปไม่มีฐานสำเนาถาวรของเนื้อหาจัดซื้อแยกจาก Google ของคุณ
        </p>
        <p>
          แอปไม่ถือกรรมสิทธิ์ ไม่ขายข้อมูล และไม่ใช้ข้อมูลเพื่อฝึกโมเดลปัญญาประดิษฐ์
          คุณเลือกชีต โฟลเดอร์ และสิทธิ์แชร์เอง
        </p>
      </LegalSection>

      <LegalSection id="privacy-processed" title="ข้อมูลที่ประมวลผล" icon={Database}>
        <ul>
          <li>
            บัญชี Google ที่ล็อกอิน (อีเมลและชื่อจาก Google แสดงในแอป ไม่เขียนลงชีต)
            แอปไม่รับและไม่เก็บรหัสผ่าน Google
          </li>
          <li>เนื้อหาที่คุณส่งหรือซิงก์ ได้แก่ รายการ ราคา ภาษี ซัพพลายเออร์ ข้อมูลบริษัทของคุณ และเลขที่เอกสาร</li>
          <li>ไฟล์รูป PDF และไฟล์สำนักงานเพื่ออ่านข้อความ</li>
          <li>ค่าตั้งค่าในเครื่อง เช่น ความยินยอม AI ชีตที่เชื่อม และคิวรอบันทึก</li>
        </ul>
      </LegalSection>

      <LegalSection id="privacy-storage" title="ที่เก็บข้อมูล" icon={HardDrive}>
        <ul>
          <li>Google Sheet และ Drive เป็นแหล่งหลักของรายการและ PDF ตามนโยบาย Google</li>
          <li>
            เบราว์เซอร์เก็บคิว โปรไฟล์บริษัท (โลโก้/ลายเซ็นชั่วคราว) และถังขยะบนเครื่อง
            จนกว่าบันทึก ลบ หรือออกจากระบบ
          </li>
          <li>
            เซิร์ฟเวอร์แอปประมวลผลไฟล์ในหน่วยความจำระหว่างคำขอ เก็บเซสชันล็อกอิน
            และเมตาขั้นต่ำ (เช่น ชีตเริ่มต้น ถังขยะข้ามเครื่องเมื่อเปิดฐานข้อมูล)
            ไม่แทนชีตสำหรับรายการ
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="privacy-google" title="Google, โฮสต์ และการอ่านเอกสาร" icon={Cloud}>
        <p>
          ต้องเชื่อม Google เพื่ออ่านและเขียนชีตและไฟล์ตามสิทธิ์ที่คุณให้ แอปโฮสต์บน Vercel
        </p>
        <p>
          PDF Excel และ CSV ที่อ่านเป็นข้อความได้แปลงด้วยโปรแกรมก่อน ไม่ส่งให้ AI
          รูปและ PDF สแกนอาจอ่านด้วย OCR บนเซิร์ฟเวอร์ (ในเครื่อง) แม้ปิดสวิตช์ AI — ไม่ส่งไป Google ในขั้นนั้น
          เมื่อเปิดความยินยอม AI อาจส่งรูปหรือข้อความไปผู้ให้บริการ OCR/AI (เช่น Google Vision) เพื่อดึงข้อความเท่านั้น
        </p>
        <p>ราคาต่อหน่วยและยอดรวมคำนวณด้วยโปรแกรม ไม่ให้ AI คิดเลข</p>
      </LegalSection>

      <LegalSection id="privacy-cookies" title="คุกกี้และที่เก็บในเบราว์เซอร์" icon={Cookie}>
        <p>
          หลังเข้าสู่ระบบ แอปถามความยินยอมผ่านหน้าต่างแจ้งคุกกี้ — กดยอมรับเพื่อบันทึกการรับทราบ
          เก็บในเบราว์เซอร์ (local storage)
        </p>
        <p>
          ขณะนี้มีเฉพาะคุกกี้จำเป็นในการใช้งานจริง
          ไม่ใช้คุกกี้โฆษณา ติดตามข้ามเว็บ หรือวิเคราะห์เพื่อขายข้อมูล
        </p>
        <ul>
          <li>
            <span className="legal-cookie-name">lnwcost_session</span> — เซสชันล็อกอิน (เข้ารหัส) ประมาณ 30 วัน
          </li>
          <li>
            <span className="legal-cookie-name">lnwcost_accounts</span> — บัญชีที่จำไว้เพื่อสลับบัญชี (เข้ารหัส)
            ประมาณ 30 วัน
          </li>
          <li>
            <span className="legal-cookie-name">lnwcost_oauth_state</span> — สถานะชั่วคราวระหว่างเข้าสู่ระบบ Google
            ประมาณ 10 นาที
          </li>
          <li>
            <span className="legal-cookie-name">lnwcost_legal</span> — บันทึกว่าบัญชียอมรับข้อกำหนดเวอร์ชันใด
            เมื่อไม่มีฐานข้อมูลแยก ประมาณ 400 วัน
          </li>
        </ul>
        <p>
          คุกกี้เหล่านี้เป็น HttpOnly (สคริปต์ในหน้าอ่านไม่ได้) และ SameSite=Lax
          ในโหมดใช้งานจริงส่งเฉพาะผ่าน HTTPS
        </p>
        <p>
          นอกจากคุกกี้ แอปเก็บคิว ความยินยอม AI และงานค้างบนแท็บในที่เก็บของเบราว์เซอร์
          (local storage, session storage, IndexedDB) บนเครื่องคุณ
          ลบได้จากการตั้งค่าเบราว์เซอร์หรือออกจากระบบพร้อมยืนยัน
        </p>
        <p>การปิดกั้นคุกกี้ที่จำเป็นจะทำให้ล็อกอินหรือยอมรับข้อกำหนดไม่สำเร็จ</p>
      </LegalSection>

      <LegalSection id="privacy-server" title="สิ่งที่เซิร์ฟเวอร์ไม่เก็บ" icon={ServerOff}>
        <p>
          หลังจบคำขออ่านเอกสาร ไม่เก็บรูปหรือสำเนาไฟล์ลงดิสก์
          log มีแค่รหัสคำขอ เส้นทาง และสถานะ ไม่มีชื่อสินค้า ราคา หรือเนื้อหาเอกสาร
        </p>
      </LegalSection>

      <LegalSection id="privacy-rights" title="สิทธิและความรับผิดชอบของคุณ" icon={Scale}>
        <ul>
          <li>ดู แก้ ลบข้อมูลในชีตหรือ Drive ผ่าน Google หรือแอปตามสิทธิ์ของคุณ</li>
          <li>ลบคิวในเครื่องโดยไม่ลบชีต หรือล้างข้อมูลเมื่อออกจากระบบพร้อมยืนยัน</li>
          <li>เพิกถอนสิทธิ์แอปที่บัญชี Google ได้ทุกเมื่อ</li>
          <li>คุณรับผิดชอบความถูกต้องของข้อมูล สิทธิ์ในเอกสารที่อัปโหลด และกฎหมายในประเทศของคุณ</li>
        </ul>
      </LegalSection>

      <LegalSection id="privacy-changes" title="การเปลี่ยนแปลงนโยบาย" icon={RefreshCw}>
        <p>อาจปรับเมื่อฟีเจอร์หรือผู้ให้บริการภายนอกเปลี่ยน เวอร์ชันบนหน้านี้มีผลต่อการใช้งานต่อไป</p>
      </LegalSection>
    </article>
  );
}