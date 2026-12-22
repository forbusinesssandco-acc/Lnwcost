import type { Metadata, Viewport } from "next";
import { Inter, Sarabun } from "next/font/google";
import { Shell } from "@/components/shell";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { brand, brandUrl, pwa } from "@/config/brand";
import { LOGIN_REVEAL_BODY_CLASS, LOGIN_REVEAL_SESSION_KEY } from "@/lib/login-reveal-pending";
import "./globals.css";

const sarabun = Sarabun({
  subsets: ["thai", "latin"],
  weight: ["400"],
  variable: "--font-sarabun",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-inter",
  display: "swap",
});

const base = brandUrl();

export const metadata: Metadata = {
  metadataBase: base,
  title: {
    default: brand.name,
    template: `%s · ${brand.name}`,
  },
  description: brand.description,
  applicationName: brand.name,
  alternates: base ? { canonical: brand.url } : undefined,
  openGraph: {
    title: brand.name,
    description: brand.description,
    url: brand.url || undefined,
    siteName: brand.name,
    locale: "th_TH",
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: brand.name }],
  },
  twitter: {
    card: "summary_large_image",
    title: brand.name,
    description: brand.description,
    images: ["/og.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    title: brand.shortName,
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: pwa.themeColor,
  colorScheme: "light",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={`${sarabun.variable} ${inter.variable} h-full`}>
      <body className="min-h-full antialiased" suppressHydrationWarning>
        {process.env.NODE_ENV === "development" ? (
          <script
            dangerouslySetInnerHTML={{
              __html:
                "(function(){try{if('serviceWorker'in navigator){navigator.serviceWorker.getRegistrations().then(function(r){r.forEach(function(x){x.unregister();});});}if('caches'in window){caches.keys().then(function(k){return Promise.all(k.map(function(n){return caches.delete(n);}));});}}catch(e){}})();",
            }}
          />
        ) : null}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(sessionStorage.getItem(${JSON.stringify(LOGIN_REVEAL_SESSION_KEY)})==="1")document.body.classList.add(${JSON.stringify(LOGIN_REVEAL_BODY_CLASS)});}catch(e){}})();`,
          }}
        />
        <Shell>{children}</Shell>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
