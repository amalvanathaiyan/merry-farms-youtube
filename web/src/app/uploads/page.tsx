"use client"
/* Upload list: finished videos in the order they go out, each with a planned date and time per channel. Many videos
 * can wait here; "one a day" fills the empty times. Sending to YouTube follows these times once it is built. */
import { CalendarClock } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { VideoCard, useVideos, type VideoRow } from "@/components/videos"
import { useLink } from "@/lib/app-context"
import type { EpisodeInfo } from "@/lib/types"

type Schedule = NonNullable<EpisodeInfo["schedule"]>
const CHANNELS: { key: keyof Schedule; label: string }[] = [
  { key: "merryfarms", label: "Merry Farms" },
  { key: "nivajoynithin", label: "NivaJoyNithin" },
]

export default function UploadsPage() {
  const link = useLink()
  const toast = useToast()
  const [rows, loading] = useVideos()
  const [time, setTime] = useState("18:00")
  const ready = rows.filter((r) => r.status.stage === "ready")
    .sort((a, b) => (first(a) || "9").localeCompare(first(b) || "9") || (a.info.ready_at ?? "").localeCompare(b.info.ready_at ?? ""))
  const done = rows.filter((r) => r.status.stage === "uploaded")

  const save = async (row: VideoRow, schedule: Schedule) => {
    const name = `episodes/${row.info.id}/episode.json`
    const latest = (await link.readJson<EpisodeInfo>(name)) ?? row.info
    await link.writeJson(name, { ...latest, schedule })
  }

  /** Give every video without a time the next free day, at the chosen time, both channels. */
  const oneADay = async () => {
    const taken = new Set(ready.map(first).filter(Boolean).map((t) => t.slice(0, 10)))
    const day = new Date()
    day.setDate(day.getDate() + 1)
    let n = 0
    for (const r of ready) {
      if (first(r)) continue
      while (taken.has(ymd(day))) day.setDate(day.getDate() + 1)
      const at = `${ymd(day)}T${time}`
      taken.add(ymd(day))
      await save(r, { merryfarms: at, nivajoynithin: at })
      n++
    }
    toast(n ? `${n} video${n === 1 ? "" : "s"} given a day` : "Every video already has a time", n ? "done" : "info")
  }

  return (
    <>
      <SectionHeader section="upload" />
      {ready.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-line bg-white p-3">
          <CalendarClock className="size-6 text-brand" aria-hidden />
          <span className="font-semibold">One a day at</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="rounded-lg border border-line px-2 py-1.5" />
          <button type="button" onClick={oneADay} className="ml-auto rounded-xl bg-brand px-4 py-2 font-semibold text-white">Fill the empty times</button>
        </div>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="px-1 text-sm font-bold tracking-wide text-muted uppercase">Waiting to go out ({ready.length})</h2>
        {ready.map((r) => <Planned key={r.info.id} row={r} onSave={async (s) => { await save(r, s); toast("Time saved") }} />)}
        {!ready.length && (
          <p className="rounded-2xl border border-dashed border-line p-4 text-center text-muted">
            {loading ? "Loading…" : <>Nothing yet. Open a video, check it, and press <b>Ready to upload</b>. <Link href="/videos" className="text-brand underline">Videos</Link></>}
          </p>
        )}
      </section>
      <p className="px-1 text-sm text-muted">
        Sending to YouTube at these times is the next part to be built. Until then the list keeps the order and the times.
      </p>
      {done.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-bold tracking-wide text-muted uppercase">On YouTube ({done.length})</h2>
          {done.map((r) => <VideoCard key={r.info.id} row={r} />)}
        </section>
      )}
    </>
  )
}

const first = (r: VideoRow) => r.info.schedule?.merryfarms || r.info.schedule?.nivajoynithin || ""
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

function Planned({ row, onSave }: { row: VideoRow; onSave: (s: Schedule) => Promise<void> }) {
  const [draft, setDraft] = useState<Schedule | null>(null)
  const s = draft ?? row.info.schedule ?? {}
  return (
    <div className="flex flex-col gap-2">
      <VideoCard row={row} />
      <div className="-mt-1 grid gap-2 rounded-2xl bg-cream p-3 sm:grid-cols-2">
        {CHANNELS.map((c) => (
          <label key={c.key} className="block text-sm">
            <span className="font-semibold">{c.label}</span>
            <input type="datetime-local" value={s[c.key] ?? ""} onChange={(e) => setDraft({ ...s, [c.key]: e.target.value || undefined })}
              className="mt-1 w-full rounded-lg border border-line bg-white px-2 py-2" />
          </label>
        ))}
        {draft && (
          <button type="button" onClick={async () => { await onSave(draft); setDraft(null) }}
            className="rounded-xl bg-brand px-4 py-2 font-semibold text-white sm:col-span-2">Save times</button>
        )}
      </div>
    </div>
  )
}
