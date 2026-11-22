import { Suspense } from "react";
import { HomeScreen } from "@/components/home-screen";
import { brand } from "@/config/brand";

function HomeFallback() {
  return <p className="page-enter text-muted">กำลังโหลด…</p>;
}

export default function Page() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: brand.name,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description: brand.description,
    inLanguage: "th",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "THB",
    },
    url: brand.url || undefined,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Suspense fallback={<HomeFallback />}>
        <HomeScreen description={brand.description} />
      </Suspense>
    </>
  );
}