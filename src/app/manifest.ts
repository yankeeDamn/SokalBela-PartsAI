import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SokalBela Parts AI",
    short_name: "Parts AI",
    description: "Verified automotive parts discovery and sourcing",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#05080e",
    theme_color: "#05080e",
    icons: [
      {
        src: "/ocr/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/ocr/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
