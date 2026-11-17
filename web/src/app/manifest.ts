import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Merry Frames Studio",
    short_name: "Merry Frames",
    description: "From your clips to your YouTube channels",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f6f3",
    // "Share → Merry Frames Studio" in the phone's gallery (public/sw.js keeps the files, /share sends them on)
    share_target: {
      action: "/share-target",
      method: "POST",
      enctype: "multipart/form-data",
      params: { title: "title", text: "text", files: [{ name: "media", accept: ["video/*", "image/*"] }] },
    },
    theme_color: "#2f4f5f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
