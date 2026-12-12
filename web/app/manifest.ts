import type { MetadataRoute } from "next";

// Home-screen web app (Android install / iOS add to home screen). Icons come from app/icon.tsx.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CROWDCUT",
    short_name: "CROWDCUT",
    description: "Festival clips, cut together.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
  };
}
