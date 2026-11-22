import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/privacy", "/terms"],
      disallow: ["/api/", "/capture", "/review", "/compare", "/queue", "/settings"],
    },
    sitemap: brand.url ? `${brand.url}/sitemap.xml` : undefined,
  };
}
