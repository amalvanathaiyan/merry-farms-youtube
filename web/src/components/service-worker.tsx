"use client"
/* Registers the service worker (public/sw.js) that receives "Share → Merry Frames Studio" from the gallery. */
import { useEffect } from "react"

export function ServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {})
    }
  }, [])
  return null
}
