import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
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
};

export default nextConfig;
