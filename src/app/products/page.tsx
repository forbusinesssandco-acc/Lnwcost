import type { Metadata } from "next";
import { ProductsScreen } from "@/components/products-screen";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: "สินค้า",
  description: `${brand.description} ค้นหาสินค้าจากประวัติราคาในชีตฐานข้อมูลรวม`,
};

export default function ProductsPage() {
  return <ProductsScreen />;
}