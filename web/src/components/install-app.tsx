"use client"
/* "Install the app": the browser offers installing only once, as a page loads, so the catcher keeps that offer for the
 * button on More. iPhones have no offer: they get the two steps in words. (The Farm For You pattern, simplified.) */
import { Download, Share, SquarePlus } from "lucide-react"
import { T } from "@/lib/i18n"
import { useEffect, useState, useSyncExternalStore } from "react"

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }
type Holder = { event: InstallEvent | null; installed: boolean }
const READY = "mf-install-ready"

const holder = (): Holder => {
  const w = window as unknown as { __mfInstall?: Holder }
  w.__mfInstall ??= { event: null, installed: false }
  return w.__mfInstall
}

export function InstallCatcher() {
  useEffect(() => {
    const onOffer = (e: Event) => {
      e.preventDefault()
      holder().event = e as InstallEvent
      window.dispatchEvent(new Event(READY))
    }
    const onInstalled = () => {
      holder().installed = true
      holder().event = null
      window.dispatchEvent(new Event(READY))
    }
    window.addEventListener("beforeinstallprompt", onOffer)
    window.addEventListener("appinstalled", onInstalled)
    return () => {
      window.removeEventListener("beforeinstallprompt", onOffer)
      window.removeEventListener("appinstalled", onInstalled)
    }
  }, [])
  return null
}

type Mode = "hidden" | "button" | "ios" | "menu"

const subscribe = (fn: () => void) => {
  window.addEventListener(READY, fn)
  return () => window.removeEventListener(READY, fn)
}
function mode(): Mode {
  const standalone = window.matchMedia("(display-mode: standalone)").matches
  if (standalone || holder().installed) return "hidden"
  if (holder().event) return "button"
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return "ios"
  return "menu"
}

export function InstallPanel() {
  const m = useSyncExternalStore(subscribe, mode, () => "hidden" as Mode)
  const [busy, setBusy] = useState(false)
  if (m === "hidden") return null
  return (
    <div className="flex items-start gap-3 rounded-2xl border-2 border-line bg-white p-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
        <Download className="size-6" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-lg leading-tight font-bold"><T>{"Install the app"}</T></div>
        {m === "button" && (
          <>
            <p className="text-sm text-muted"><T>{"Opens from the home screen like any app."}</T></p>
            <button type="button" disabled={busy} onClick={async () => {
              setBusy(true)
              const e = holder().event
              if (e) {
                await e.prompt()
                await e.userChoice
              }
              setBusy(false)
            }} className="mt-2 rounded-xl bg-brand px-4 py-2.5 font-semibold text-white hover:bg-brand-dark"><T>{"Install"}</T></button>
          </>
        )}
        {m === "ios" && (
          <p className="text-sm text-muted">
            <T>{"In Safari: tap"}</T> <Share className="inline size-4" aria-label="Share" /> <T>{"Share, then"}</T> <SquarePlus className="inline size-4" aria-hidden /> <b>Add to Home Screen</b>.
          </p>
        )}
        {m === "menu" && <p className="text-sm text-muted">In Chrome: open the ⋮ menu, then <b>Add to Home screen</b> (or <b><T>{"Install app"}</T></b>).</p>}
      </div>
    </div>
  )
}
