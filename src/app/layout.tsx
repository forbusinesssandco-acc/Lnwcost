import type { Metadata, Viewport } from "next";
import Script from "next/script";
import localFont from "next/font/local";
import { Shell } from "@/components/shell";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { brand, brandUrl, pwa } from "@/config/brand";
import { LOGIN_REVEAL_COOKIE } from "@/lib/login-reveal-pending";
import "./globals.css";

const sarabun = localFont({
  src: "../../public/fonts/Sarabun-Regular.ttf",
  weight: "400",
  variable: "--font-sarabun",
  display: "swap",
});

const inter = localFont({
  src: "../../public/fonts/Inter-Variable.ttf",
  weight: "400",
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
    <html lang="th" className={`${sarabun.variable} ${inter.variable} h-full`} suppressHydrationWarning>
      <head>
        <style
          dangerouslySetInnerHTML={{
            __html:
              'html[data-login-reveal="1"],html[data-login-reveal="1"] body{background:#fff}html[data-login-reveal="1"] body{visibility:hidden}html[data-login-reveal="1"] .login-reveal-splash{visibility:visible}',
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(document.cookie.split(";").some(function(p){return p.trim()==="${LOGIN_REVEAL_COOKIE}=1"})){document.documentElement.setAttribute("data-login-reveal","1");}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full antialiased" suppressHydrationWarning>
        <Script
          id="lnwcost-login-reveal-pending"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(document.cookie.split(";").some(function(p){return p.trim()==="${LOGIN_REVEAL_COOKIE}=1"})){document.documentElement.setAttribute("data-login-reveal","1");}}catch(e){}})();`,
          }}
        />
        <Shell>{children}</Shell>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
