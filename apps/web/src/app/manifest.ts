import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ParkQuest",
    short_name: "ParkQuest",
    description: "Stamp a passport for every park you visit, earn badges, and see where your friends have been.",
    start_url: "/",
    display: "standalone",
    background_color: "#F2EBDB",
    theme_color: "#1F3D2E",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
