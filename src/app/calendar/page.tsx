import type { Metadata } from "next";
import { GoodsWatchScreen } from "@/components/goods-watch-screen";

export const metadata: Metadata = {
  title: "ปฏิทิน",
};

export default function CalendarPage() {
  return <GoodsWatchScreen />;
}
