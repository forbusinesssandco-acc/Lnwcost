import type { Metadata } from "next";
import { CompareScreen } from "@/components/compare-screen";

export const metadata: Metadata = {
  title: "เทียบราคา",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <CompareScreen />;
}
