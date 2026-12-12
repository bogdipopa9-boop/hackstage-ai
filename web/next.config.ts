import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-hosted: .next/standalone/server.js (see Dockerfile).
  output: "standalone",
  cacheComponents: true,
  // scripts/dev-phone.sh: let a phone on the same Wi-Fi load dev assets from this Mac's LAN address.
  allowedDevOrigins: process.env.CROWDCUT_DEV_HOST ? [process.env.CROWDCUT_DEV_HOST] : [],
  partialPrefetching: true,
  experimental: {
    // Client router cache for dynamic pages (Next's default is 0 s: every visit refetches). With 30 s a
    // Back / Close to a screen seen moments ago (home, the camera, the profile) is instant, like a
    // native back, instead of a round trip behind a loading state. router.refresh() still clears it
    // (sign-in, log out and deletes call it), and the pages load their live data on the client.
    staleTimes: { dynamic: 30 },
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
