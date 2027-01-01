import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
const browserSourceMaps = process.env.LNWCOST_BROWSER_SOURCE_MAPS === "1";
const contentSecurityPolicy = isProd
  ? "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'"
  : "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' ws:; worker-src 'self'; manifest-src 'self'; frame-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    inlineCss: true,
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
  poweredByHeader: false,
  productionBrowserSourceMaps: browserSourceMaps,
  devIndicators: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  serverExternalPackages: [
    "@firecrawl/anydoc",
    "@firecrawl/anydoc-win32-x64-msvc",
    "@firecrawl/anydoc-linux-x64-gnu",
    "@firecrawl/anydoc-linux-arm64-gnu",
    "pdf-to-img",
    "pdfjs-dist",
    "@napi-rs/canvas",
  ],
  outputFileTracingIncludes: {
    "/api/convert/document": ["./node_modules/@napi-rs/canvas*/**/*", "./node_modules/pdfjs-dist/**/*", "./node_modules/@firecrawl/anydoc-linux-*/**/*"],
    "/api/import/preview": ["./node_modules/@napi-rs/canvas*/**/*", "./node_modules/pdfjs-dist/**/*", "./node_modules/@firecrawl/anydoc-linux-*/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  webpack(config, { dev }) {
    if (dev) {
      // Keep Tailwind utilities available when developing with --webpack.
      config.module.rules.push({
        resource: /[\\/]src[\\/]app[\\/]globals\.css$/i,
        enforce: "pre",
        loader: "@tailwindcss/turbopack",
      });
    }
    return config;
  },
  async redirects() {
    return [
      { source: "/capture", destination: "/", permanent: true },
      { source: "/compare", destination: "/", permanent: true },
      { source: "/queue", destination: "/", permanent: true },
      { source: "/captured", destination: "/suppliers", permanent: true },
      { source: "/calendar", destination: "/work", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          ...(isProd
            ? [
                { key: "Strict-Transport-Security", value: "max-age=15552000" },
                { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
                { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
                { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
              ]
            : []),
        ],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/sw.js",
        headers: [
          // no-store blocks bfcache audits on some tooling paths; SW still revalidates each load
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
