import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Merry Farms Studio",
    short_name: "MF Studio",
    description: "From Joy's clips to both YouTube channels",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f6f3",
    theme_color: "#2f4f5f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
