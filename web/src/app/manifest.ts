import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Merry Farms Studio",
    short_name: "MF Studio",
    description: "From Joy's clips to both YouTube channels",
    start_url: "/",
    display: "standalone",
    background_color: "#fffbea",
    theme_color: "#a8262b",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
