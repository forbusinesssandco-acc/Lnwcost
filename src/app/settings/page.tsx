import type { Metadata } from "next";
import { SettingsScreen } from "@/components/settings-screen";

export const metadata: Metadata = {
  title: "ตั้งค่า",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <SettingsScreen />;
}
