import type { Metadata } from "next";
import { GoodsWatchScreen } from "@/components/goods-watch-screen";

export const metadata: Metadata = {
  title: "ติดตามงาน",
};

export default function WorkPage() {
  return <GoodsWatchScreen />;
}
