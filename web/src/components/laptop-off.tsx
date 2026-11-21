"use client"
/* When work is waiting and no laptop is on: says so plainly (which laptop, last seen when) and offers to ask someone
 * at home to turn it on (the phone's share sheet: WhatsApp, SMS …). A laptop cannot be switched on from the app;
 * once on, the worker starts by itself at sign-in and picks the work up. */
import { Laptop as LaptopIcon, Share2 } from "lucide-react"
import { useState } from "react"
import { laptopOn, useLaptops } from "@/components/shell"
import { Button, timeAgo } from "@/components/ui"
import { useT } from "@/lib/i18n"

export function LaptopOff({ what }: { what?: string }) {
  const { t } = useT()
  const laptops = useLaptops()
  const [copied, setCopied] = useState(false)
  if (!laptops.length || laptops.some(laptopOn)) return null
  const last = [...laptops].sort((a, b) => (b.last_seen ?? "").localeCompare(a.last_seen ?? ""))[0]
  const ask = async () => {
    const text = t("Please turn on the laptop ({name}) and sign in to Windows: Merry Frames has work waiting{what}.", { name: last.name, what: what ? `: ${what}` : "" })
    try {
      if (navigator.share) { await navigator.share({ text }); return }
    } catch { return } // the person closed the share sheet
    try { await navigator.clipboard.writeText(text); setCopied(true) } catch { window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank") }
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <LaptopIcon className="size-6 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <b>{t("The laptop is off")}</b> · {t("{name}, last seen {ago}.", { name: last.name, ago: timeAgo(last.last_seen) })}{" "}
        {t("The work starts by itself as soon as it is turned on.")}
      </span>
      <Button small kind="secondary" onClick={ask}><Share2 className="size-4" aria-hidden /> {copied ? t("Message copied ✓") : t("Ask someone to turn it on")}</Button>
    </div>
  )
}
