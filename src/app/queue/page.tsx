import type { Metadata } from "next";
import { QueueScreen } from "@/components/queue-screen";

export const metadata: Metadata = {
  title: "คิวซิงก์",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <QueueScreen />;
}
