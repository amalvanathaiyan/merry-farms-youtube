"use client"
/* On YouTube: every video on each channel, read from YouTube by a laptop (tools/worker.py yt_library) — also the
 * ones uploaded before the studio or from YouTube Studio. Views, likes, comments, privacy; and per video: change the
 * title and description, the privacy (public / unlisted / private), the thumbnail, or delete it (yt_video). */
import { ExternalLink, ImageUp, Pencil, RefreshCw, Trash2 } from "lucide-react"
import Link from "next/link"
import { useEffect, useMemo, useRef, useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { useLaptops, laptopOn } from "@/components/shell"
import { useToast } from "@/components/toast"
import { useJson, useLink, useWatch } from "@/lib/app-context"
import { useChannels } from "@/lib/channels"
import { T, useT } from "@/lib/i18n"
import { allJobs, newJob, type Job } from "@/lib/link"

interface YTVideo {
  id: string; url: string; title: string; description: string; published?: string; privacy?: string; publish_at?: string | null
  seconds: number; short: boolean; views: number; likes: number; comments: number; thumb: string
  studio?: { episode: string; kind: string }
}
interface Library { fetched?: string; title?: string; subscribers?: number; views?: number; count?: number; videos: YTVideo[] }
type Show = "all" | "videos" | "shorts" | "hidden"

const num = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n))
const length = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "")

export default function YouTubePage() {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const [channels] = useChannels()
  const laptops = useLaptops()
  const linked = laptops.flatMap((l) => l.youtube ?? []).join(",")
  const connected = useMemo(() => new Set(linked.split(",").filter(Boolean)), [linked])
  const [picked, setPicked] = useState("")
  const ch = picked || channels.find((c) => connected.has(c.id))?.id || channels[0]?.id || ""
  const [lib] = useJson<Library>(ch ? `youtube/${ch}.json` : null)
  const [show, setShow] = useState<Show>("all")
  const [jobs, setJobs] = useState<Job[]>([])
  useWatch("episodes/_app/", async () => setJobs((await allJobs(link)).filter((j) => j.episode === "_app" && (j.type === "yt_library" || j.type === "yt_video"))))
  const reading = jobs.some((j) => j.type === "yt_library" && (j.state === "queued" || j.state === "running"))
  const working = (vid: string) => jobs.find((j) => j.type === "yt_video" && j.params?.video === vid && (j.state === "queued" || j.state === "running"))
  const failed = jobs[0]?.state === "failed" ? jobs[0] : undefined // the latest request went wrong
  const anyOn = laptops.some(laptopOn)

  const refresh = async () => { await newJob(link, "_app", "yt_library", ch ? { channel: ch } : {}); toast(t("A laptop is reading the channel from YouTube"), "info") }
  // the first visit to a channel: read it once
  const asked = useRef<Record<string, boolean>>({})
  useEffect(() => {
    if (!ch || lib || asked.current[ch] || !connected.has(ch) || reading) return
    asked.current[ch] = true
    const go = setTimeout(() => { newJob(link, "_app", "yt_library", { channel: ch }) }, 1500)
    return () => clearTimeout(go)
  }, [ch, lib, connected, reading, link])

  const videos = (lib?.videos ?? []).filter((v) => show === "all" || (show === "videos" ? !v.short : show === "shorts" ? v.short : v.privacy !== "public"))
  const act = async (v: YTVideo, params: Record<string, string>, said: string) => {
    await newJob(link, "_app", "yt_video", { channel: ch, video: v.id, ...params })
    toast(t(said), "info")
  }

  return (
    <>
      <SectionHeader section="youtube" back={{ href: "/uploads", label: "Upload list" }} hint={null} />
      <div className="flex flex-wrap gap-2">
        {channels.map((c) => (
          <button key={c.id} type="button" onClick={() => setPicked(c.id)} aria-pressed={ch === c.id}
            className={`min-h-11 rounded-full border-2 px-4 font-semibold ${ch === c.id ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>{c.name}</button>
        ))}
      </div>

      {!connected.has(ch) && (
        <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900"><T>{"This channel is not connected on a laptop yet, so it cannot be read or changed."}</T> <Link href="/channels" className="font-semibold underline"><T>{"Connect in Channels"}</T></Link></p>
      )}
      {(connected.has(ch) || lib) && (
        <section className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-line bg-white p-3 text-sm">
          {lib?.title && <div><b className="text-base">{lib.title}</b><div className="text-muted">{num(lib.subscribers ?? 0)} {t("subscribers")} · {num(lib.views ?? 0)} {t("views")} · {lib.count} {t("videos")}</div></div>}
          <span className="ml-auto text-xs text-muted">{lib?.fetched ? `${t("Read")} ${new Date(lib.fetched).toLocaleString()}` : ""}</span>
          <button type="button" disabled={reading} onClick={refresh} className="flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-line px-3 font-semibold disabled:opacity-60">
            <RefreshCw className={`size-4 ${reading ? "motion-safe:animate-spin" : ""}`} aria-hidden /> {t(reading ? "Reading…" : "Refresh")}
          </button>
          <Link href="/insights" className="flex min-h-10 items-center rounded-xl bg-brand px-3 font-semibold text-white"><T>{"What works"}</T> ›</Link>
          {!anyOn && <p className="w-full text-xs text-amber-800"><T>{"No laptop is on: refreshing and changes wait until one is."}</T></p>}
        </section>
      )}
      {failed && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{failed.message}</p>}

      {lib && (
        <div className="flex flex-wrap gap-1.5">
          {([["all", "All"], ["videos", "Videos"], ["shorts", "Shorts"], ["hidden", "Not public"]] as [Show, string][]).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setShow(k)} aria-pressed={show === k}
              className={`min-h-9 rounded-lg border-2 px-3 text-sm font-semibold ${show === k ? "border-brand bg-brand-soft text-brand" : "border-line bg-white"}`}>{t(label)}</button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3">
        {videos.map((v) => <VideoRow key={v.id} v={v} busy={working(v.id)?.message ?? (working(v.id) ? t("Waiting for the laptop…") : "")} act={act} channel={ch} />)}
        {lib && !videos.length && <p className="rounded-2xl border border-dashed border-line p-4 text-center text-muted"><T>{"No videos here."}</T></p>}
        {!lib && connected.has(ch) && <p className="rounded-2xl border border-dashed border-line p-4 text-center text-muted">{t(anyOn ? "Reading the channel from YouTube…" : "Turn a laptop on to read the channel.")}</p>}
      </div>
    </>
  )
}

function VideoRow({ v, busy, act, channel }: { v: YTVideo; busy: string; act: (v: YTVideo, p: Record<string, string>, said: string) => Promise<void>; channel: string }) {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(v.title)
  const [desc, setDesc] = useState(v.description)
  const [asking, setAsking] = useState(false)
  const pic = useRef<HTMLInputElement>(null)
  const planned = v.publish_at && new Date(v.publish_at) > new Date()
  const privacy = planned ? "planned" : v.privacy ?? "public"
  const badge: Record<string, string> = { public: "bg-green-100 text-green-800", unlisted: "bg-sky-100 text-sky-800", private: "bg-slate-200 text-slate-700", planned: "bg-amber-100 text-amber-900" }
  return (
    <article className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-3 text-sm">
      <div className="flex gap-3">
        <a href={v.url} target="_blank" rel="noreferrer" className="relative w-32 shrink-0 overflow-hidden rounded-lg bg-slate-200 sm:w-40">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {v.thumb && <img src={v.thumb} alt="" className="aspect-video w-full object-cover" />}
          <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-xs font-semibold text-white">{v.short ? "Short" : length(v.seconds)}</span>
        </a>
        <div className="min-w-0 flex-1">
          <a href={v.url} target="_blank" rel="noreferrer" className="line-clamp-2 font-semibold wrap-anywhere text-ink hover:underline">{v.title}</a>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            <span className={`rounded-full px-2 py-0.5 font-semibold ${badge[privacy]}`}>{planned ? `${t("public on")} ${day(v.publish_at)}` : t(privacy)}</span>
            <span>{day(v.published)}</span>
            <span>· {num(v.views)} {t("views")} · {num(v.likes)} 👍 · {num(v.comments)} 💬</span>
            {v.studio && <Link href={`/episodes/${v.studio.episode}`} className="font-semibold text-brand"><T>{"made here"}</T></Link>}
          </div>
        </div>
      </div>

      {busy ? <p className="rounded-lg bg-brand-soft p-2 text-brand">{busy}</p> : editing ? (
        <div className="flex flex-col gap-2">
          <label><span className="font-semibold"><T>{"Title"}</T></span>
            <input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-2 py-1.5" />
            <span className="text-xs text-muted">{title.length}/100</span></label>
          <label><span className="font-semibold"><T>{"Description"}</T></span>
            <textarea rows={6} value={desc} maxLength={5000} onChange={(e) => setDesc(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-2 py-1.5" /></label>
          <div className="flex gap-2">
            <button type="button" disabled={!title.trim()} onClick={async () => { await act(v, { action: "edit", title, description: desc }, "Sending the new title and description to YouTube"); setEditing(false) }}
              className="flex-1 rounded-lg bg-brand py-2 font-semibold text-white disabled:opacity-40"><T>{"Save on YouTube"}</T></button>
            <button type="button" onClick={() => { setEditing(false); setTitle(v.title); setDesc(v.description) }} className="rounded-lg border-2 border-line px-3 font-semibold"><T>{"Cancel"}</T></button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <select value={v.privacy ?? "public"} onChange={(e) => act(v, { action: "privacy", privacy: e.target.value }, `Making it ${e.target.value} on YouTube`)}
            aria-label={t("Who can see it")} className="min-h-9 rounded-lg border-2 border-line bg-white px-2 font-semibold">
            <option value="public">{t("Public")}</option>
            <option value="unlisted">{t("Unlisted (only with the link)")}</option>
            <option value="private">{t("Private (only you)")}</option>
          </select>
          <button type="button" onClick={() => setEditing(true)} className="flex min-h-9 items-center gap-1 rounded-lg border-2 border-line px-2.5 font-semibold"><Pencil className="size-4" aria-hidden /> <T>{"Title and description"}</T></button>
          {!v.short && (
            <>
              <input ref={pic} type="file" accept="image/jpeg,image/png" hidden onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ""
                if (!f) return
                if (f.size > 2 * 1024 * 1024) { toast(t("A thumbnail must be under 2 MB (YouTube's limit)"), "problem"); return }
                const name = `youtube/thumbs/${channel}-${v.id}-${Date.now()}.${f.type === "image/png" ? "png" : "jpg"}`
                await link.writeFile(name, f)
                await act(v, { action: "thumbnail", file: name }, "Sending the new thumbnail to YouTube")
              }} />
              <button type="button" onClick={() => pic.current?.click()} className="flex min-h-9 items-center gap-1 rounded-lg border-2 border-line px-2.5 font-semibold"><ImageUp className="size-4" aria-hidden /> <T>{"Thumbnail"}</T></button>
            </>
          )}
          <a href={`https://studio.youtube.com/video/${v.id}/edit`} target="_blank" rel="noreferrer" className="flex min-h-9 items-center gap-1 rounded-lg border-2 border-line px-2.5 font-semibold text-muted">Studio <ExternalLink className="size-3.5" aria-hidden /></a>
          {!asking ? (
            <button type="button" onClick={() => setAsking(true)} className="ml-auto flex min-h-9 items-center gap-1 rounded-lg border-2 border-red-200 px-2.5 font-semibold text-red-700"><Trash2 className="size-4" aria-hidden /> <T>{"Delete"}</T></button>
          ) : (
            <span className="flex w-full flex-wrap items-center gap-2 rounded-lg bg-red-50 p-2">
              <T>{"Deleted for good: its views and comments are lost. Making it private keeps them."}</T>
              <button type="button" onClick={async () => { setAsking(false); await act(v, { action: "delete" }, "Deleting it from YouTube") }} className="rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white"><T>{"Yes, delete"}</T></button>
              <button type="button" onClick={() => setAsking(false)} className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold"><T>{"Cancel"}</T></button>
            </span>
          )}
        </div>
      )}
    </article>
  )
}
