/* Merry Frames Studio service worker: only for "Share → Merry Frames Studio" from the phone's gallery.
 * The shared videos and photos arrive as a form POST to /share-target; they are kept on the phone (Cache Storage,
 * "mf-shared") and the app opens /share to send them on. Every other request goes to the network as usual. */
const SHARED = "mf-shared"

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()))

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== "POST" || url.pathname !== "/share-target") return
  event.respondWith((async () => {
    const form = await event.request.formData()
    const files = form.getAll("media").filter((f) => f && typeof f === "object" && "size" in f)
    const cache = await caches.open(SHARED)
    for (const old of await cache.keys()) await cache.delete(old)
    let i = 0
    for (const f of files) {
      await cache.put(`/shared/${i++}`, new Response(f, {
        headers: { "content-type": f.type || "application/octet-stream", "x-name": encodeURIComponent(f.name || `shared-${i}`),
          "x-modified": String(f.lastModified || Date.now()), "content-length": String(f.size) },
      }))
    }
    return Response.redirect(`/share?n=${files.length}`, 303)
  })())
})
