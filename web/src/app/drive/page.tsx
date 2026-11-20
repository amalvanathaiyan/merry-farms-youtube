"use client"
/* Clips: every clip in the library (Google Drive by default; also added from a laptop or uploaded in the app), by day, with what happened to it (not used yet, in which video, ready, on YouTube),
 * its quality, and a way to make a video from the clips not used yet. Clips not used yet or only in videos already on
 * YouTube can be deleted: they go to the Bin for 30 days (lib/clipbin.ts). */
import { CheckCircle2, CircleDashed, Clapperboard, CloudUpload, FolderOpen, PlusCircle, RefreshCw, RotateCcw, Trash2, Upload } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { dayLabel, timeAgo } from "@/components/ui"
import { useVideos } from "@/components/videos"
import { useApp, useJson, useLink, useWatch } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import { CLIP_STATE, clipUses, type ClipState, type ClipUse } from "@/lib/library"
import { episodeJobs, newJob, type Job } from "@/lib/link"
import { binClips, CLIP_BIN_DAYS, clipGoneOn, purgeClips, restoreClips, useClipBin } from "@/lib/clipbin"
import type { ClipsFile } from "@/lib/types"

type Filter = "waiting" | "used" | "uploaded" | "all" | "bin"

export default function DrivePage() {
  const { t } = useT()
  const link = useLink()
  const router = useRouter()
  const toast = useToast()
  const [clips] = useJson<ClipsFile>("clips.json")
  const [rows] = useVideos()
  const [filter, setFilter] = useState<Filter>("waiting")
  const [picked, setPicked] = useState<string[]>([])
  const [bin, reloadBin] = useClipBin()
  const [asking, setAsking] = useState(false)
  const { user, role } = useApp()
  const canDelete = role !== "viewer"
  const [checks, setChecks] = useState<Job[]>([])
  useWatch("episodes/_app/jobs/", async () => setChecks(await episodeJobs(link, "_app")))
  const checking = checks.some((j) => j.state === "queued" || j.state === "running")

  const all = clipUses(clips?.days ?? {}, rows)
  const uses = all.filter((u) => !bin[u.clip.src]) // the Bin's clips are hidden everywhere else
  const binned = all.filter((u) => bin[u.clip.src])
  const pickedUses = uses.filter((u) => picked.includes(u.clip.src))
  const toBin = async () => {
    await binClips(link, picked, user)
    await reloadBin()
    toast(t("{n} clip(s) moved to the Bin: restore them within {d} days", { n: picked.length, d: CLIP_BIN_DAYS }))
    setPicked([]); setAsking(false)
  }
  const count = (f: Filter) => uses.filter((u) => match(f, u.state)).length
  const shown = uses.filter((u) => match(filter, u.state))
  const days = [...new Set(shown.map((u) => u.day))]

  return (
    <>
      <SectionHeader section="drive" hint={clips?.scanned ? `${t("Google Drive (Merry-Farms-Clips) and added videos")} · ${timeAgo(clips.scanned)}` : undefined}
        tabs={[
          { key: "waiting", label: "Not used", icon: CircleDashed, count: count("waiting") },
          { key: "used", label: "In a video", icon: Clapperboard, count: count("used") },
          { key: "uploaded", label: "On YouTube", icon: Upload, count: count("uploaded") },
          { key: "all", label: "All", icon: FolderOpen, count: uses.length },
          ...(binned.length || filter === "bin" ? [{ key: "bin", label: "Bin", icon: Trash2, count: binned.length }] : []),
        ]} active={filter} onTab={(k) => { setFilter(k as Filter); setPicked([]); setAsking(false) }} />

      <div className="flex flex-wrap gap-2">
        <Link href="/new" className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-brand px-4 font-bold text-white hover:bg-brand-dark">
          <PlusCircle className="size-5" aria-hidden /> {t("New video")}
        </Link>
        <button type="button" disabled={checking} onClick={async () => {
          await newJob(link, "_app", "scan")
          setChecks(await episodeJobs(link, "_app"))
          toast(t("Checking Drive for new clips"), "info")
        }} className="flex min-h-12 items-center gap-2 rounded-2xl border-2 border-line bg-white px-4 font-semibold disabled:opacity-50">
          <RefreshCw className={`size-5 ${checking ? "motion-safe:animate-spin" : ""}`} aria-hidden /> {t(checking ? "Checking…" : "Check Drive")}
        </button>
      </div>

      <Link href="/add" className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand px-4 font-bold text-white">
        <CloudUpload className="size-5" aria-hidden /> <T>{"Add clips"}</T>
      </Link>

      {filter === "bin" && <ClipBinList binned={binned} bin={bin} canDelete={canDelete} onChange={reloadBin} />}
      {filter !== "bin" && days.map((day) => (
        <section key={day} className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-bold tracking-wide text-muted uppercase">{dayLabel(day)}</h2>
          {shown.filter((u) => u.day === day).map((u) => (
            <ClipCard key={u.clip.src} use={u} picked={picked.includes(u.clip.src)}
              onPick={u.state === "waiting" || (canDelete && u.state === "uploaded") ? () => { setAsking(false); setPicked((p) => p.includes(u.clip.src) ? p.filter((x) => x !== u.clip.src) : [...p, u.clip.src]) } : undefined} />
          ))}
        </section>
      ))}
      {filter !== "bin" && !shown.length && (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">
          {t(filter === "waiting" ? "Every clip is already in a video." : "Nothing here yet.")}
        </p>
      )}

      {picked.length > 0 && (
        <div className="fixed inset-x-0 bottom-[76px] z-10 border-t border-line bg-cream/95 backdrop-blur lg:bottom-0">
          {asking ? (
            <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-3 text-sm">
              <span>{t("{n} clip(s) go to the Bin for {d} days, then are deleted from Google Drive (into Drive's own Trash). Videos already on YouTube are not touched.", { n: picked.length, d: CLIP_BIN_DAYS })}</span>
              <div className="flex gap-2">
                <button type="button" onClick={toBin} className="rounded-xl bg-red-700 px-4 py-2 font-semibold text-white"><T>{"Yes, delete"}</T></button>
                <button type="button" onClick={() => setAsking(false)} className="rounded-xl border border-line bg-white px-4 py-2 font-semibold"><T>{"No, keep them"}</T></button>
              </div>
            </div>
          ) : (
            <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
              <span className="font-semibold">{t("{n} chosen", { n: picked.length })}</span>
              <div className="flex gap-2">
                {canDelete && <button type="button" onClick={() => setAsking(true)} aria-label={t("Delete")}
                  className="flex items-center gap-1 rounded-xl border-2 border-red-200 bg-white px-3 py-2.5 font-semibold text-red-700"><Trash2 className="size-4" aria-hidden /> <T>{"Delete"}</T></button>}
                {pickedUses.every((u) => u.state === "waiting") && (
                  <button type="button" onClick={() => router.push(`/new?clips=${encodeURIComponent(picked.join("|"))}`)}
                    className="rounded-xl bg-brand px-4 py-2.5 font-semibold text-white">{t("Make a video")}</button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  )
}

function ClipBinList({ binned, bin, canDelete, onChange }: { binned: ClipUse[]; bin: Record<string, { at: string }>; canDelete: boolean; onChange: () => Promise<void> }) {
  const { t, lang } = useT()
  const link = useLink()
  const toast = useToast()
  const [asking, setAsking] = useState<string | null>(null)
  const day = (d: Date) => d.toLocaleDateString(lang === "ta" ? "ta-IN" : "en-GB", { day: "numeric", month: "short" })
  if (!binned.length) return <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted"><T>{"The bin is empty."}</T></p>
  const forGood = async (srcs: string[]) => { setAsking(null); await purgeClips(link, srcs); toast(t("The laptop is deleting them"), "info") }
  return (
    <>
      <p className="text-sm text-muted">{t("Deleted clips stay here for {d} days, then the laptop deletes them from Google Drive (they wait 30 more days in Drive's own Trash). A clip that a video still being worked on uses is never deleted.", { d: CLIP_BIN_DAYS })}</p>
      {binned.map((u) => (
        <section key={u.clip.src} className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-3">
          <b className="wrap-anywhere">{u.clip.name}</b>
          <span className="text-sm text-muted">{t("Deleted for good on {d}", { d: day(clipGoneOn(bin[u.clip.src].at)) })}</span>
          {canDelete && (asking !== u.clip.src ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={async () => { await restoreClips(link, [u.clip.src]); await onChange(); toast(t("Restored: it is back in Clips")) }}
                className="flex items-center gap-1 rounded-lg bg-leaf px-3 py-2 font-semibold text-white"><RotateCcw className="size-4" aria-hidden /> <T>{"Restore"}</T></button>
              <button type="button" onClick={() => setAsking(u.clip.src)} className="rounded-lg border-2 border-red-200 px-3 py-2 font-semibold text-red-700"><T>{"Delete for good now"}</T></button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-2 text-sm text-red-950">
              <span><T>{"The file is deleted from Google Drive (into Drive's own Trash for 30 days)."}</T></span>
              <button type="button" onClick={() => forGood([u.clip.src])} className="rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white"><T>{"Yes, delete for good"}</T></button>
              <button type="button" onClick={() => setAsking(null)} className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold"><T>{"No"}</T></button>
            </div>
          ))}
        </section>
      ))}
      {canDelete && binned.length > 1 && (asking !== "_all" ? (
        <button type="button" onClick={() => setAsking("_all")} className="rounded-xl border-2 border-red-200 bg-white px-3 py-2 font-semibold text-red-700">{t("Empty the bin ({n})", { n: binned.length })}</button>
      ) : (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-2 text-sm text-red-950">
          <span>{t("All {n} are deleted from Google Drive (into Drive's own Trash for 30 days).", { n: binned.length })}</span>
          <button type="button" onClick={() => forGood(binned.map((u) => u.clip.src))} className="rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white"><T>{"Yes, delete for good"}</T></button>
          <button type="button" onClick={() => setAsking(null)} className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold"><T>{"No"}</T></button>
        </div>
      ))}
    </>
  )
}

const match = (f: Filter, s: ClipState) =>
  f === "all" || (f === "waiting" && s === "waiting") || (f === "used" && (s === "in-video" || s === "ready")) || (f === "uploaded" && s === "uploaded")

function ClipCard({ use, picked, onPick }: { use: ClipUse; picked: boolean; onPick?: () => void }) {
  const link = useLink()
  const [url, setUrl] = useState("")
  const { clip, videos, state } = use
  useEffect(() => {
    if (clip.thumb) link.fileUrl(clip.thumb).then(setUrl)
  }, [clip.thumb, link])
  const body = (
    <>
      <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-slate-200">
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="size-full object-cover" />
        )}
        {onPick && (
          <span className={`absolute top-1 right-1 grid size-6 place-items-center rounded-full ${picked ? "bg-brand text-white" : "bg-white/90"}`}>
            {picked && <CheckCircle2 className="size-4" aria-hidden />}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-semibold wrap-anywhere">{clip.name}</div>
        <div className="text-sm text-muted">
          <T>{clip.orientation === "portrait" ? "Upright (Short)" : "Sideways (long video)"}</T> · {Math.round(clip.seconds ?? 0)} s
          {clip.size ? ` · ${(clip.size / 1e6).toFixed(1)} MB` : ""}
        </div>
        <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${CLIP_STATE[state].style}`}><T>{CLIP_STATE[state].label}</T></span>
        {videos.map((v) => (
          <Link key={v.info.id} href={`/episodes/${v.info.id}`} className="mt-1 block text-sm font-semibold text-brand">
            {v.info.name} · <T>{v.status.label}</T> →
          </Link>
        ))}
        {clip.warnings.map((w) => <div key={w} className="mt-1 text-sm text-amber-800">⚠ {w}</div>)}
      </div>
    </>
  )
  return onPick ? (
    <button type="button" onClick={onPick} className={`flex gap-3 rounded-2xl border-2 bg-white p-3 text-left ${picked ? "border-brand" : "border-line"}`}>{body}</button>
  ) : (
    <div className="flex gap-3 rounded-2xl border-2 border-line bg-white p-3">{body}</div>
  )
}
