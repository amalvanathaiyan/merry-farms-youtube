"use client"
/* Upload list: finished videos in the order they go out, a publish time per channel, and what is already on YouTube.
 * A ready video with a time is sent by a laptop by itself (private until its time, then YouTube makes it public);
 * "Send now", "Pause" and "Delete from YouTube" are here too. Times are kept in UTC so every laptop agrees. */
import { CalendarClock, ExternalLink, Pause, Send, Trash2 } from "lucide-react"
import { T } from "@/lib/i18n"
import Link from "next/link"
import { useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { useLaptops } from "@/components/shell"
import { useToast } from "@/components/toast"
import { VideoCard, useVideos, type VideoRow } from "@/components/videos"
import { useJson, useLink } from "@/lib/app-context"
import { useChannels } from "@/lib/channels"
import { newJob } from "@/lib/link"
import type { EpisodeInfo, Settings } from "@/lib/types"

type Schedule = NonNullable<EpisodeInfo["schedule"]>

/** The channels a video goes to: its own choice, or every channel. */
function useVideoChannels() {
  const [all] = useChannels()
  return (row: VideoRow) => all.filter((c) => !row.info.channels?.length || row.info.channels.includes(c.id)).map((c) => ({ key: c.id, label: c.name }))
}

/** "2026-11-20T12:30:00.000Z" ↔ the phone's own local date and time for the input. */
const toInput = (iso?: string) => {
  if (!iso) return ""
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ""
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
const fromInput = (v: string) => (v ? new Date(v).toISOString() : undefined)
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "")

export default function UploadsPage() {
  const link = useLink()
  const toast = useToast()
  const [rows, loading] = useVideos()
  const laptops = useLaptops()
  const [settings] = useJson<Settings>("settings.json")
  const [chosen, setTime] = useState("")
  const time = chosen || settings?.uploads?.time || "18:00"
  const ready = rows.filter((r) => r.status.stage === "ready")
    .sort((a, b) => (first(a) || "9").localeCompare(first(b) || "9") || (a.info.ready_at ?? "").localeCompare(b.info.ready_at ?? ""))
  const done = rows.filter((r) => r.status.stage === "uploaded")
  const connected = new Set(laptops.flatMap((l) => l.youtube ?? []))
  const [allChannels] = useChannels()
  const channelsOf = useVideoChannels()

  const save = async (row: VideoRow, schedule: Schedule) => {
    const name = `episodes/${row.info.id}/episode.json`
    const latest = (await link.readJson<EpisodeInfo>(name)) ?? row.info
    await link.writeJson(name, { ...latest, schedule })
  }

  /** Give every video without a time the next free day, at the chosen time, both channels. */
  const oneADay = async () => {
    const taken = new Set(ready.map(first).filter(Boolean).map((t) => toInput(t).slice(0, 10)))
    const day = new Date()
    day.setDate(day.getDate() + 1)
    let n = 0
    for (const r of ready) {
      if (first(r)) continue
      while (taken.has(ymd(day))) day.setDate(day.getDate() + 1)
      const at = fromInput(`${ymd(day)}T${time}`)
      taken.add(ymd(day))
      await save(r, Object.fromEntries(channelsOf(r).map((c) => [c.key, at])))
      n++
    }
    toast(n ? `${n} video${n === 1 ? "" : "s"} given a day` : "Every video already has a time", n ? "done" : "info")
  }

  return (
    <>
      <SectionHeader section="upload" />
      {allChannels.some((c) => !connected.has(c.id)) && (
        <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
          {connected.size ? `Not connected yet: ${allChannels.filter((c) => !connected.has(c.id)).map((c) => c.name).join(", ")}.` : "No channel is connected yet, so nothing is sent."}
          {" "}Connecting is done once on the laptop: <Link href="/help#publishing" className="font-semibold underline">how</Link>.
        </p>
      )}
      {ready.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-line bg-white p-3">
          <CalendarClock className="size-6 text-brand" aria-hidden />
          <span className="font-semibold"><T>{"One a day at"}</T></span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="rounded-lg border border-line px-2 py-1.5" />
          <button type="button" onClick={oneADay} className="ml-auto rounded-xl bg-brand px-4 py-2 font-semibold text-white"><T>{"Fill the empty times"}</T></button>
        </div>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="px-1 text-sm font-bold tracking-wide text-muted uppercase">Waiting to go out ({ready.length})</h2>
        {ready.map((r) => <Planned key={r.info.id} row={r} onSave={async (s) => { await save(r, s); toast("Time saved: it is sent by itself") }}
          onSend={async () => { await newJob(link, r.info.id, "publish"); toast("Sending to YouTube", "info") }} />)}
        {!ready.length && (
          <p className="rounded-2xl border border-dashed border-line p-4 text-center text-muted">
            {loading ? "Loading…" : <>Nothing yet. Open a video, check it, and press <b><T>{"Ready to upload"}</T></b>. <Link href="/videos" className="text-brand underline"><T>{"Videos"}</T></Link></>}
          </p>
        )}
      </section>
      {done.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="px-1 text-sm font-bold tracking-wide text-muted uppercase">On YouTube ({done.length})</h2>
          {done.map((r) => <OnYouTube key={r.info.id} row={r} />)}
        </section>
      )}
    </>
  )
}

const first = (r: VideoRow) => Object.values(r.info.schedule ?? {}).filter(Boolean).sort()[0] || ""
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

function Planned({ row, onSave, onSend }: { row: VideoRow; onSave: (s: Schedule) => Promise<void>; onSend: () => Promise<void> }) {
  const CHANNELS = useVideoChannels()(row)
  const [draft, setDraft] = useState<Schedule | null>(null)
  const s = draft ?? row.info.schedule ?? {}
  const has = Object.values(s).some(Boolean)
  return (
    <div className="flex flex-col gap-2">
      <VideoCard row={row} />
      <div className="-mt-1 grid gap-2 rounded-2xl bg-cream p-3 sm:grid-cols-2">
        {CHANNELS.map((c) => (
          <label key={c.key} className="block text-sm">
            <span className="font-semibold">{c.label}</span>
            <input type="datetime-local" value={toInput(s[c.key])} onChange={(e) => setDraft({ ...s, [c.key]: fromInput(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-line bg-white px-2 py-2" />
          </label>
        ))}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          {draft && <button type="button" onClick={async () => { await onSave(draft); setDraft(null) }}
            className="flex-1 rounded-xl bg-brand px-4 py-2 font-semibold text-white"><T>{"Save times"}</T></button>}
          {!draft && has && <button type="button" onClick={onSend} disabled={!row.final}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-line bg-white px-4 py-2 font-semibold disabled:opacity-50">
            <Send className="size-4" aria-hidden /> <T>{row.final ? "Send to YouTube now" : "Waiting for the full quality"}</T></button>}
        </div>
        <p className="text-xs text-muted sm:col-span-2">
          {has ? "Sent by a laptop by itself once the full quality is made; private on YouTube until this time." : "Set a time for each channel; empty = not sent to that channel."}
        </p>
      </div>
    </div>
  )
}

function OnYouTube({ row }: { row: VideoRow }) {
  const [all] = useChannels()
  const CHANNELS = all.map((c) => ({ key: c.id, label: c.name }))
  const link = useLink()
  const toast = useToast()
  const [asking, setAsking] = useState(false)
  const ups = row.info.uploads ?? {}
  return (
    <div className="flex flex-col gap-2">
      <VideoCard row={row} />
      <div className="-mt-1 flex flex-col gap-2 rounded-2xl bg-cream p-3 text-sm">
        {CHANNELS.map((c) => Object.entries(ups[c.key] ?? {}).map(([kind, u]) => (
          <a key={c.key + kind} href={u.url} target="_blank" className="flex items-center justify-between gap-2 font-semibold text-brand">
            <span>{c.label} · {kind === "short" ? "Short" : "video"}{u.publish_at ? ` · goes public ${when(u.publish_at)}` : ""}{u.privacy === "private" ? " · paused" : ""}</span>
            <ExternalLink className="size-4 shrink-0" aria-hidden />
          </a>
        )))}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={async () => { await newJob(link, row.info.id, "unpublish"); toast("Pausing on YouTube", "info") }}
            className="flex items-center gap-1.5 rounded-xl border-2 border-line bg-white px-3 py-2 font-semibold"><Pause className="size-4" aria-hidden /> <T>{"Pause (make private)"}</T></button>
          {!asking ? (
            <button type="button" onClick={() => setAsking(true)} className="flex items-center gap-1.5 rounded-xl border-2 border-red-200 bg-white px-3 py-2 font-semibold text-red-700">
              <Trash2 className="size-4" aria-hidden /> <T>{"Delete from YouTube"}</T></button>
          ) : (
            <span className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-2">
              <T>{"Its views and comments on YouTube are lost."}</T>
              <button type="button" onClick={async () => { await newJob(link, row.info.id, "remove"); setAsking(false); toast("Deleting from YouTube", "info") }}
                className="rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white"><T>{"Yes, delete"}</T></button>
              <button type="button" onClick={() => setAsking(false)} className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold"><T>{"Cancel"}</T></button>
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
