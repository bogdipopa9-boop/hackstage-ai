import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-hosted: .next/standalone/server.js (see Dockerfile).
  output: "standalone",
  cacheComponents: true,
  // scripts/dev-phone.sh: let a phone on the same Wi-Fi load dev assets from this Mac's LAN address.
  allowedDevOrigins: process.env.CROWDCUT_DEV_HOST ? [process.env.CROWDCUT_DEV_HOST] : [],
  partialPrefetching: true,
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
