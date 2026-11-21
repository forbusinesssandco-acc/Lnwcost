import type { Metadata } from "next";
import { CaptureScreen } from "@/components/capture-screen";

export const metadata: Metadata = {
  title: "บันทึกบิล",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <CaptureScreen />;
}
