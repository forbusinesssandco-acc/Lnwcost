import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-3 pt-6">
      <h1 className="text-2xl font-medium">ไม่พบหน้านี้</h1>
      <Link href="/" className="inline-flex min-h-12 items-center font-medium text-emerald">
        กลับหน้าหลัก
      </Link>
    </div>
  );
}
