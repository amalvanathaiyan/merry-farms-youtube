"use client"
/* One channel's part of a video in the Upload list (each channel goes out on its own):
 *   to approve  → its YouTube title, thumbnail and description as they will show; Approve, or Not for this channel
 *   approved    → a time (private on YouTube until then), or Send now
 *   on YouTube  → its links; Pause / Show again / Delete, for this channel only
 * The laptop sends only approved channels (tools/worker.py approved_for). */
import { Check, ExternalLink, Eye, Pause, Send, Trash2, X } from "lucide-react"
import { useEffect, useState } from "react"
import { useToast } from "@/components/toast"
import type { VideoRow } from "@/components/videos"
import { useApp, useJson, useLink } from "@/lib/app-context"
import type { Channel } from "@/lib/channels"
import { T, useT } from "@/lib/i18n"
import { newJob, now } from "@/lib/link"
import { nextSlot } from "@/lib/insights"
import type { Build, Edit, EpisodeInfo, Settings } from "@/lib/types"

export const toInput = (iso?: string) => {
  if (!iso) return ""
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ""
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
export const fromInput = (v: string) => (v ? new Date(v).toISOString() : undefined)
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "")

/** Approved for this channel (videos made ready before approvals existed count as approved). */
export const isApproved = (info: EpisodeInfo, ch: string) => !info.approved || !!info.approved[ch]
export const isOnYouTube = (info: EpisodeInfo, ch: string) => Object.values(info.uploads?.[ch] ?? {}).some((u) => u?.id)

/** The titles on one channel: its own, else the shared ones (tools/make_video.py title_for). */
export function titleFor(edit: Edit | null, ch: string) {
  const own = edit?.channel?.[ch]?.title ?? {}
  const shared = edit?.title ?? {}
  return { ta: own.ta?.trim() || shared.ta || "", en: own.en?.trim() || shared.en || "" }
}
/** The YouTube title as the laptop writes it (tools/worker.py yt_title). */
export function youTubeTitle(edit: Edit | null, info: EpisodeInfo, ch: string, kind: "long" | "short") {
  const t = titleFor(edit, ch)
  let s = [t.ta.trim(), (t.en || info.name).trim()].filter(Boolean).join(" | ") || info.name
  if (edit?.day) s += ` · நாள் ${edit.day}`
  if (kind === "short" && s.length + 8 <= 100) s += " #Shorts"
  return s.slice(0, 100)
}

async function saveInfo(link: ReturnType<typeof useLink>, id: string, change: (i: EpisodeInfo) => EpisodeInfo) {
  const name = `episodes/${id}/episode.json`
  const latest = await link.readJson<EpisodeInfo>(name)
  if (latest) await link.writeJson(name, change(latest))
}

export function ChannelRelease({ row, channel, all, onChange }: { row: VideoRow; channel: Channel; all: string[]; onChange: () => void }) {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const { user } = useApp()
  const { info } = row
  const id = info.id
  const ch = channel.id
  const [edit] = useJson<Edit>(`episodes/${id}/edit.json`)
  const [build] = useJson<Build>(`episodes/${id}/build.json`)
  const [time, setTime] = useState<string | null>(null)
  const [settings] = useJson<Settings>("settings.json")
  const best = settings?.uploads?.best?.[ch]
  const [asking, setAsking] = useState(false)
  const [thumb, setThumb] = useState("")
  const choice = edit?.channel?.[ch]?.thumbnail ?? edit?.thumbnail?.choice ?? 1
  const thumbFile = build?.files.find((f) => f === `${ch}-thumbnail-${choice}.png`)
  const hasLong = !!edit?.long?.segments?.length
  const hasShort = !!edit?.short?.segments?.length
  useEffect(() => {
    if (thumbFile) link.fileUrl(`episodes/${id}/out/${thumbFile}`).then(setThumb)
  }, [link, id, thumbFile])

  const change = async (fn: (i: EpisodeInfo) => EpisodeInfo, said: string) => {
    await saveInfo(link, id, fn)
    onChange()
    toast(t(said))
  }
  const approved = isApproved(info, ch)
  const ups = info.uploads?.[ch] ?? {}
  const scheduled = info.schedule?.[ch]

  const box = "flex flex-col gap-2 rounded-2xl border-2 bg-white p-3 text-sm"
  const head = (
    <div className="flex flex-wrap items-center gap-2">
      <span className="size-3 shrink-0 rounded-full" style={{ background: channel.colors?.title_bg ?? "#2f4f5f" }} aria-hidden />
      <b className="text-base">{channel.name}</b>
    </div>
  )

  // ── on YouTube ──────────────────────────────────────────────────────────────────────────────────────────────
  if (isOnYouTube(info, ch)) {
    const paused = Object.values(ups).some((u) => u?.privacy === "private" && !u.publish_at)
    return (
      <div className={`${box} border-green-300`}>
        {head}
        {Object.entries(ups).map(([kind, u]) => u?.id && (
          <a key={kind} href={u.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-2 font-semibold text-brand">
            <span>{kind === "short" ? "Short" : t("Video")}
              {u.publish_at && new Date(u.publish_at) > new Date() ? ` · ${t("goes public")} ${when(u.publish_at)}` : ""}
              {u.privacy === "private" && !u.publish_at ? ` · ${t("paused")}` : ""}</span>
            <ExternalLink className="size-4 shrink-0" aria-hidden />
          </a>
        ))}
        <div className="flex flex-wrap gap-2">
          {!paused ? (
            <button type="button" onClick={async () => { await newJob(link, id, "unpublish", { channel: ch }); toast(t("Pausing on YouTube"), "info") }}
              className="flex items-center gap-1.5 rounded-xl border-2 border-line px-3 py-2 font-semibold"><Pause className="size-4" aria-hidden /> <T>{"Pause (make private)"}</T></button>
          ) : (
            <button type="button" onClick={async () => { await newJob(link, id, "unpublish", { channel: ch, privacy: "public" }); toast(t("Showing it again on YouTube"), "info") }}
              className="flex items-center gap-1.5 rounded-xl border-2 border-line px-3 py-2 font-semibold"><Eye className="size-4" aria-hidden /> <T>{"Show again (public)"}</T></button>
          )}
          {!asking ? (
            <button type="button" onClick={() => setAsking(true)} className="flex items-center gap-1.5 rounded-xl border-2 border-red-200 px-3 py-2 font-semibold text-red-700">
              <Trash2 className="size-4" aria-hidden /> <T>{"Delete from YouTube"}</T></button>
          ) : (
            <span className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-2">
              <T>{"Its views and comments on YouTube are lost."}</T>
              <button type="button" onClick={async () => { await newJob(link, id, "remove", { channel: ch }); setAsking(false); toast(t("Deleting from YouTube"), "info") }}
                className="rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white"><T>{"Yes, delete"}</T></button>
              <button type="button" onClick={() => setAsking(false)} className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold"><T>{"Cancel"}</T></button>
            </span>
          )}
        </div>
      </div>
    )
  }

  // ── to approve: what YouTube will show ─────────────────────────────────────────────────────────────────────
  const preview = (
    <div className="flex gap-3">
      <div className="aspect-video w-36 shrink-0 overflow-hidden rounded-lg bg-slate-200 sm:w-44">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {thumb ? <img src={thumb} alt="" className="size-full object-cover" /> : <span className="grid size-full place-items-center p-1 text-center text-xs text-muted">{hasLong ? t("Thumbnail after the next build") : "Short"}</span>}
      </div>
      <div className="min-w-0 flex-1">
        {hasLong && <p className="font-semibold wrap-anywhere">{youTubeTitle(edit, info, ch, "long")}</p>}
        {hasShort && <p className="text-muted wrap-anywhere">Short: {youTubeTitle(edit, info, ch, "short")}</p>}
        <p className="mt-1 line-clamp-2 text-xs text-muted">{edit?.description?.[ch] || t("Description: filled in from the titles (Details → Descriptions)")}</p>
      </div>
    </div>
  )

  if (!approved) {
    return (
      <div className={`${box} border-amber-300`}>
        {head}
        {preview}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => change((i) => ({ ...i, approved: { ...i.approved, [ch]: { at: now(), by: user ?? undefined } } }), `Approved for ${channel.name}`)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-green-700 px-3 py-2 font-semibold text-white"><Check className="size-4" aria-hidden /> {t("Approve for")} {channel.name}</button>
          <a href={`/episodes/${id}?tab=details`} className="rounded-xl border-2 border-line px-3 py-2 font-semibold"><T>{"Change title or thumbnail"}</T></a>
          <button type="button" onClick={() => change((i) => ({ ...i, channels: (i.channels?.length ? i.channels : all).filter((x) => x !== ch) }), `Not for ${channel.name}`)}
            className="flex items-center gap-1 rounded-xl border-2 border-line px-3 py-2 font-semibold text-muted"><X className="size-4" aria-hidden /> <T>{"Not for this channel"}</T></button>
        </div>
      </div>
    )
  }

  // ── approved: a time, or now ───────────────────────────────────────────────────────────────────────────────
  const value = time ?? toInput(scheduled)
  return (
    <div className={`${box} border-brand`}>
      {head}
      {preview}
      <label className="block">
        <span className="font-semibold"><T>{"Goes public on YouTube at"}</T></span>
        <input type="datetime-local" value={value} onChange={(e) => setTime(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-2 py-2" />
      </label>
      {best && (
        <button type="button" onClick={() => setTime(toInput(nextSlot(best)))} className="self-start rounded-lg bg-brand-soft px-2.5 py-1 text-sm font-semibold text-brand">
          {t("Best on this channel")}: {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][best.day]} {String(best.hour).padStart(2, "0")}:00 → {t("use the next one")}
        </button>
      )}
      <div className="flex flex-wrap gap-2">
        {time !== null && time !== toInput(scheduled) && (
          <button type="button" onClick={async () => { await change((i) => ({ ...i, schedule: { ...i.schedule, [ch]: fromInput(time) } }), time ? "Time saved: it is sent by itself" : "Time removed"); setTime(null) }}
            className="flex-1 rounded-xl bg-brand px-3 py-2 font-semibold text-white"><T>{"Save time"}</T></button>
        )}
        <button type="button" disabled={!row.final} onClick={async () => {
          await saveInfo(link, id, (i) => ({ ...i, schedule: { ...i.schedule, [ch]: i.schedule?.[ch] && new Date(i.schedule[ch]!) > new Date() ? i.schedule[ch] : now() } }))
          await newJob(link, id, "publish", { channel: ch })
          onChange()
          toast(`${t("Sending to")} ${channel.name}`, "info")
        }} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-line px-3 py-2 font-semibold disabled:opacity-50">
          <Send className="size-4" aria-hidden /> {row.final ? (scheduled && new Date(scheduled) > new Date() ? t("Upload now (public at its time)") : t("Upload now")) : t("Waiting for the full quality")}
        </button>
        <button type="button" onClick={() => change((i) => { const a = { ...i.approved }; delete a[ch]; return { ...i, approved: a } }, "Approval taken back")}
          className="rounded-xl border-2 border-line px-3 py-2 font-semibold text-muted"><T>{"Take back approval"}</T></button>
      </div>
      <p className="text-xs text-muted">{scheduled ? t("A laptop uploads it by itself; it stays private on YouTube until this time.") : t("Set a time, or upload now.")}</p>
      {!!row.final?.synthetic?.length && (
        <p className="rounded-lg bg-violet-50 p-2 text-xs text-violet-900"><T>{"Made with your trained voice (Sound like me): it is marked on YouTube as \"altered or synthetic content\", as YouTube asks."}</T></p>
      )}
    </div>
  )
}
