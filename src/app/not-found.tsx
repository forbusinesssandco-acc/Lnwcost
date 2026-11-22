import { GlassTextLink } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="page-enter space-y-4 pt-6">
      <h1 className="text-2xl">ไม่พบหน้านี้</h1>
      <GlassTextLink href="/">กลับหน้าหลัก</GlassTextLink>
    </div>
  );
}