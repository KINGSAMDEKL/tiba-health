/**
 * Next.js configuration for Tiba Health.
 *
 * Purpose: standalone output for Docker/Vercel, security headers (CSP + hardening),
 * `no-store` for admin/API responses, Tailwind 4 via Turbopack, and `pg` bundling.
 * Rules: no application logic here; security headers are documented inline below.
 */
import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

// Baseline Content-Security-Policy. Next.js emits inline hydration/RSC scripts
// and Tailwind/React use inline style attributes, so 'unsafe-inline' is
// required for scripts/styles; the policy still blocks third-party script
// origins, framing, plugins and base-URL hijacking. Dev mode also needs
// 'unsafe-eval' and websockets for Turbopack HMR.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isProd ? "" : " ws: wss:"}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isProd
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // Bundle `pg` instead of treating it as an external server package. Next's
  // default external list forces Turbopack to junction node_modules/pg into
  // .next, which fails on filesystems that do not support reparse points.
  transpilePackages: ["pg"],
  images: {
    unoptimized: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // Admin pages contain patient data: never cache them in browsers or
        // intermediary proxies.
        source: "/admin/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/api/admin/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
    ];
  },
};

export default nextConfig;
