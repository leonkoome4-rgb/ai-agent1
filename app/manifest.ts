import type { MetadataRoute } from "next";

/** Lets people add Sema to their home screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sema AI — Msaidizi wako wa AI",
    short_name: "Sema",
    description: "Ongea na Sema kwa Kiswahili, English au Sheng. Talk to Sema, your AI helper.",
    start_url: "/",
    display: "standalone",
    background_color: "#f3e6d2",
    theme_color: "#24130c",
    lang: "sw",
    categories: ["education", "health", "utilities"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
