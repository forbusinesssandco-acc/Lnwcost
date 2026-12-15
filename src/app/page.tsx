import dynamic from "next/dynamic";
import { HomeSignedInGate } from "@/components/home-signed-in-gate";
import { HomeRevealMount } from "@/components/home-reveal-mount";
import { brand } from "@/config/brand";

function HomeFallback() {
  return null;
}

const HomeScreen = dynamic(
  () => import("@/components/home-screen").then((m) => ({ default: m.HomeScreen })),
  { loading: () => <HomeFallback /> },
);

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
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <HomeSignedInGate>
        <HomeRevealMount />
        <div className="bento-home pb-6 md:pb-8">
          <h1 className="sr-only">หน้าหลัก</h1>
          <HomeScreen />
        </div>
      </HomeSignedInGate>
    </>
  );
}