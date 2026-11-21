"use client"
/* Ready to upload, in one step: which channels (each approved at once) and when: at each channel's best time
 * (learned from its views, or the usual upload time), now, or later (chosen in the Upload list). The laptop makes the
 * full quality and sends each approved channel at its time by itself (tools/worker.py: scheduled uploads). */
import { CalendarClock, Clock, Send, X } from "lucide-react"
import { useState } from "react"
import { laptopOn, useLaptops } from "@/components/shell"
import { Button } from "@/components/ui"
import { useApp, useJson } from "@/lib/app-context"
import { useChannels } from "@/lib/channels"
import { useT } from "@/lib/i18n"
import { nextSlot } from "@/lib/insights"
import { now } from "@/lib/link"
import type { EpisodeInfo, Settings } from "@/lib/types"

type When = "best" | "now" | "later"

/** The next upload time for a channel: its best slot if learned, else tomorrow (or today if still ahead) at the
 * usual time (Upload list, default 18:00). Days already taken by other videos of the channel are skipped. */
export function nextTime(best: { day: number; hour: number } | undefined, usual: string, taken: Set<string>): string {
  if (best) {
    let at = new Date(nextSlot(best))
    while (taken.has(at.toISOString().slice(0, 10))) at = new Date(at.getTime() + 7 * 86400000)
    return at.toISOString()
  }
  const [h, m] = usual.split(":").map(Number)
  const d = new Date()
  d.setHours(h || 18, m || 0, 0, 0)
  if (d.getTime() < Date.now() + 3600000) d.setDate(d.getDate() + 1)
  while (taken.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() + 1)
  return d.toISOString()
}

export function ReadySheet({ info, others, onDone, onClose }: {
  info: EpisodeInfo; others: EpisodeInfo[]; onDone: (patch: Partial<EpisodeInfo>) => Promise<void>; onClose: () => void
}) {
  const { t } = useT()
  const { user } = useApp()
  const [channels] = useChannels()
  const [settings] = useJson<Settings>("settings.json")
  const laptops = useLaptops()
  const mine = channels.filter((c) => !info.channels?.length || info.channels.includes(c.id))
  const connected = new Set(laptops.flatMap((l) => l.youtube ?? []))
  const [picked, setPicked] = useState<string[]>(() => mine.map((c) => c.id))
  const [when, setWhen] = useState<When>("best")
  const [busy, setBusy] = useState(false)
  const usual = settings?.uploads?.time || "18:00"
  const takenFor = (ch: string) => new Set(others.filter((o) => o.id !== info.id).map((o) => o.schedule?.[ch]).filter(Boolean).map((x) => new Date(x!).toISOString().slice(0, 10)))
  const times = Object.fromEntries(mine.map((c) => [c.id, nextTime(settings?.uploads?.best?.[c.id], usual, takenFor(c.id))]))
  const show = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })

  const go = async () => {
    setBusy(true)
    const at = now()
    const approved = { ...(info.approved ?? {}) }
    const schedule = { ...(info.schedule ?? {}) }
    for (const ch of picked) {
      approved[ch] = { at, by: user ?? undefined }
      if (when === "best") schedule[ch] = times[ch]
      if (when === "now") schedule[ch] = at
    }
    await onDone({ approved, schedule, status: "ready", ready_at: at }) // scheduled + approved: the laptop sends it
    setBusy(false)
  }

  const opt = (k: When, icon: React.ReactNode, title: string, note: string) => (
    <button type="button" role="radio" aria-checked={when === k} onClick={() => setWhen(k)}
      className={`flex items-start gap-3 rounded-xl border-2 p-3 text-left ${when === k ? "border-brand bg-brand-soft/40" : "border-line bg-white"}`}>
      <span className="mt-0.5 text-brand">{icon}</span>
      <span><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{note}</span></span>
    </button>
  )

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true" aria-label={t("Ready to upload")}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-cream p-4 sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">{t("Ready to upload")}</h2>
          <button type="button" onClick={onClose} aria-label={t("Close")} className="rounded-full p-2"><X className="size-5" aria-hidden /></button>
        </div>
        <p className="text-sm text-muted">{t("Approve it for these channels:")}</p>
        <div className="mt-2 flex flex-col gap-2">
          {mine.map((c) => (
            <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border-2 border-line bg-white px-3">
              <input type="checkbox" checked={picked.includes(c.id)} className="size-6"
                onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))} />
              <span className="flex-1 font-semibold">{c.name}</span>
              {when === "best" && picked.includes(c.id) && <span className="text-sm text-muted">{show(times[c.id])}</span>}
              {!connected.has(c.id) && <span className="text-xs text-amber-800">{t("not connected yet")}</span>}
            </label>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted">{t("When:")}</p>
        <div className="mt-2 flex flex-col gap-2">
          {opt("best", <CalendarClock className="size-5" aria-hidden />, t("At the best time (recommended)"),
            t("Each channel at its best time from its views, or at {time} on a free day. Private on YouTube until then.", { time: usual }))}
          {opt("now", <Send className="size-5" aria-hidden />, t("Now"), t("As soon as the laptop has made the full quality."))}
          {opt("later", <Clock className="size-5" aria-hidden />, t("Later"), t("Approved; choose the time in the Upload list."))}
        </div>
        {!laptops.some(laptopOn) && <p className="mt-3 rounded-xl bg-amber-50 p-2 text-sm text-amber-900">{t("The laptop is off: it is sent once a laptop is on.")}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Button kind="ghost" onClick={onClose}>{t("Cancel")}</Button>
          <Button disabled={busy || !picked.length} onClick={go}>{t(when === "later" ? "Approve" : "Approve and send")}</Button>
        </div>
      </div>
    </div>
  )
}
