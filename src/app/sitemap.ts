import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = brand.url || "http://localhost:3000";
  return [
    { url: `${base}/` },
    { url: `${base}/privacy` },
    { url: `${base}/terms` },
  ];
}
