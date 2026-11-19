"use client"
/* Upload list: finished videos, each channel on its own (components/channel-release.tsx): approve per channel, then a
 * time (sent by a laptop by itself, private until then) or Upload now; on YouTube: pause, show again or delete per
 * channel; a channel can be left out ("Not for this channel") and added back. Times are kept in UTC. */
import { CalendarClock, Plus } from "lucide-react"
import { T, useT } from "@/lib/i18n"
import Link from "next/link"
import { useState } from "react"
import { ChannelRelease, fromInput, isApproved, isOnYouTube, toInput } from "@/components/channel-release"
import { SectionHeader } from "@/components/section-header"
import { useLaptops } from "@/components/shell"
import { useToast } from "@/components/toast"
import { VideoCard, useVideos, type VideoRow } from "@/components/videos"
import { useJson, useLink } from "@/lib/app-context"
import { useChannels, type Channel } from "@/lib/channels"
import { newJob } from "@/lib/link"
import type { EpisodeInfo, Final, Settings } from "@/lib/types"

export default function UploadsPage() {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const [rows, loading] = useVideos()
  const laptops = useLaptops()
  const [settings] = useJson<Settings>("settings.json")
  const [chosen, setTime] = useState("")
  const time = chosen || settings?.uploads?.time || "18:00"
  const [allChannels] = useChannels()
  const [, bump] = useState(0)
  const all = allChannels.map((c) => c.id)
  const mineOf = (r: VideoRow) => allChannels.filter((c) => !r.info.channels?.length || r.info.channels.includes(c.id))
  const leftOut = (r: VideoRow) => allChannels.filter((c) => r.info.channels?.length && !r.info.channels.includes(c.id))
  const pending = (r: VideoRow) => mineOf(r).filter((c) => !isOnYouTube(r.info, c.id))
  const listed = rows.filter((r) => r.status.stage === "ready" || r.status.stage === "uploaded")
  const waiting = listed.filter((r) => pending(r).length)
    .sort((a, b) => (first(a) || "9").localeCompare(first(b) || "9") || (a.info.ready_at ?? "").localeCompare(b.info.ready_at ?? ""))
  const done = listed.filter((r) => !pending(r).length)
  const connected = new Set(laptops.flatMap((l) => l.youtube ?? []))

  const save = async (id: string, change: (i: EpisodeInfo) => EpisodeInfo) => {
    const name = `episodes/${id}/episode.json`
    const latest = await link.readJson<EpisodeInfo>(name)
    if (latest) await link.writeJson(name, change(latest))
  }
  const addBack = (r: VideoRow) => async (c: Channel) => {
    await save(r.info.id, (i) => ({ ...i, channels: [...new Set([...(i.channels ?? []), c.id])] }))
    const final = await link.readJson<Final>(`episodes/${r.info.id}/final.json`)
    if (final && !final.files.some((f) => f.startsWith(`${c.id}-`))) await newJob(link, r.info.id, "build", { final: "1" }) // its own version
    toast(`${t("Back for")} ${c.name}`)
  }

  /** Every approved channel without a time gets the next free day for that channel, at the chosen time. */
  const oneADay = async () => {
    let n = 0
    for (const c of allChannels) {
      const taken = new Set(waiting.map((r) => toInput(r.info.schedule?.[c.id]).slice(0, 10)).filter(Boolean))
      const day = new Date()
      day.setDate(day.getDate() + 1)
      for (const r of waiting) {
        if (!pending(r).some((x) => x.id === c.id) || !isApproved(r.info, c.id) || r.info.schedule?.[c.id]) continue
        while (taken.has(ymd(day))) day.setDate(day.getDate() + 1)
        const at = fromInput(`${ymd(day)}T${time}`)
        taken.add(ymd(day))
        await save(r.info.id, (i) => ({ ...i, schedule: { ...i.schedule, [c.id]: at } }))
        n++
      }
    }
    bump((x) => x + 1)
    toast(n ? t("{n} upload(s) given a day", { n }) : t("Every approved channel already has a time"), n ? "done" : "info")
  }

  return (
    <>
      <SectionHeader section="upload" />
      {allChannels.some((c) => !connected.has(c.id)) && (
        <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
          {connected.size ? `${t("Not connected yet")}: ${allChannels.filter((c) => !connected.has(c.id)).map((c) => c.name).join(", ")}.` : t("No channel is connected yet, so nothing is sent.")}
          {" "}<Link href="/channels" className="font-semibold underline"><T>{"Connect in Channels"}</T></Link>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 px-1 text-sm text-muted">
        <span className="flex-1"><T>{"Each channel goes out on its own: approve it, then give it a time or upload it now."}</T></span>
        <Link href="/youtube" className="rounded-xl border-2 border-line bg-white px-3 py-1.5 font-semibold text-brand"><T>{"Everything on YouTube"}</T> ›</Link>
      </div>
      {waiting.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-line bg-white p-3">
          <CalendarClock className="size-6 text-brand" aria-hidden />
          <span className="font-semibold"><T>{"One a day per channel at"}</T></span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="rounded-lg border border-line px-2 py-1.5" />
          <button type="button" onClick={oneADay} className="ml-auto rounded-xl bg-brand px-4 py-2 font-semibold text-white"><T>{"Fill the empty times"}</T></button>
        </div>
      )}
      <section className="flex flex-col gap-4">
        <h2 className="px-1 text-sm font-bold tracking-wide text-muted uppercase">{t("Waiting to go out")} ({waiting.length})</h2>
        {waiting.map((r) => <VideoBlock key={r.info.id} row={r} channels={mineOf(r)} leftOut={leftOut(r)} all={all} onChange={() => bump((x) => x + 1)} onAddBack={addBack(r)} />)}
        {!waiting.length && (
          <p className="rounded-2xl border border-dashed border-line p-4 text-center text-muted">
            {loading ? t("Loading…") : <>{t("Nothing waiting. Open a video, check it, and press")} <b><T>{"Ready to upload"}</T></b>. <Link href="/videos" className="text-brand underline"><T>{"Videos"}</T></Link></>}
          </p>
        )}
      </section>
      {done.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="px-1 text-sm font-bold tracking-wide text-muted uppercase">{t("On YouTube")} ({done.length})</h2>
          {done.map((r) => <VideoBlock key={r.info.id} row={r} channels={mineOf(r)} leftOut={leftOut(r)} all={all} onChange={() => bump((x) => x + 1)} onAddBack={addBack(r)} />)}
        </section>
      )}
    </>
  )
}

function VideoBlock({ row, channels, leftOut, all, onChange, onAddBack }: {
  row: VideoRow; channels: Channel[]; leftOut: Channel[]; all: string[]; onChange: () => void; onAddBack: (c: Channel) => Promise<void>
}) {
  const { t } = useT()
  return (
    <div className="flex flex-col gap-2">
      <VideoCard row={row} />
      <div className="grid gap-2 lg:grid-cols-2">
        {channels.map((c) => <ChannelRelease key={c.id} row={row} channel={c} all={all} onChange={onChange} />)}
      </div>
      {leftOut.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-1 text-sm text-muted">
          <T>{"Not for"}</T> {leftOut.map((c) => c.name).join(", ")}
          {leftOut.map((c) => (
            <button key={c.id} type="button" onClick={() => onAddBack(c)} className="flex items-center gap-1 rounded-lg border border-line bg-white px-2 py-1 font-semibold text-brand">
              <Plus className="size-4" aria-hidden /> {t("Also for")} {c.name}</button>
          ))}
        </div>
      )}
    </div>
  )
}

const first = (r: VideoRow) => Object.values(r.info.schedule ?? {}).filter(Boolean).sort()[0] || ""
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
