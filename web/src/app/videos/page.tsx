"use client"
/* Videos: every video with its picture, status and next step, in tabs by where it is. Select picks several to put
 * in the bin (with one tap for those whose clips are gone from Drive); the Bin tab restores them or deletes them for
 * good (by itself after 30 days). */
import { CheckCircle2, Clapperboard, Hammer, PlusCircle, RotateCcw, Trash2, Upload } from "lucide-react"
import Link from "next/link"
import { Suspense, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { SectionHeader } from "@/components/section-header"
import { useToast } from "@/components/toast"
import { useVideos, VideoCard, type VideoRow } from "@/components/videos"
import { useApp, useJson, useLink, useWatch } from "@/lib/app-context"
import { BIN_DAYS, clipsGone, deleteForGood, goneOn, listEpisodes, moveToBin, restoreFromBin } from "@/lib/episodes"
import { T, useT } from "@/lib/i18n"
import type { ClipsFile, EpisodeInfo } from "@/lib/types"

type Filter = "working" | "ready" | "uploaded" | "all" | "bin"
const IN: Record<Exclude<Filter, "bin">, (r: VideoRow) => boolean> = {
  working: (r) => !["ready", "uploaded"].includes(r.status.stage),
  ready: (r) => r.status.stage === "ready",
  uploaded: (r) => r.status.stage === "uploaded",
  all: () => true,
}
const onYouTube = (e: EpisodeInfo) => Object.values(e.uploads ?? {}).some((k) => Object.values(k ?? {}).some((u) => u?.id))

export default function VideosPage() {
  return <Suspense><Videos /></Suspense>
}

function Videos() {
  const q = useSearchParams()
  const { t } = useT()
  const link = useLink()
  const { user, role } = useApp()
  const toast = useToast()
  const [all, loading] = useVideos()
  const [hidden, setHidden] = useState<Set<string>>(new Set()) // just put in the bin: gone at once, before the list refreshes
  const [clips] = useJson<ClipsFile>("clips.json")
  const [bin, setBin] = useState<EpisodeInfo[]>([])
  const reloadBin = async () => setBin(await listEpisodes(link, true))
  useWatch("episodes/", reloadBin)
  const binIds = new Set(bin.map((e) => e.id))
  const rows = all.filter((r) => !hidden.has(r.info.id) && !binIds.has(r.info.id))
  const [filter, setFilter] = useState<Filter>((q.get("show") as Filter) || "working")
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const canDelete = role !== "viewer"

  // clips no longer in the clip list (moved, renamed or deleted in Drive), per video
  const gone = useMemo(() => {
    const known = new Set(Object.values(clips?.days ?? {}).flat().map((c) => c.src))
    const out = new Map<string, string[]>()
    if (!clips) return out
    for (const r of rows) { const g = clipsGone(r.info, known); if (g.length) out.set(r.info.id, g) }
    return out
  }, [rows, clips])

  const shown = filter === "bin" ? [] : rows.filter(IN[filter])
  const flip = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const stop = () => { setPicking(false); setPicked(new Set()); setAsking(false) }
  const pickedRows = rows.filter((r) => picked.has(r.info.id))
  const live = pickedRows.filter((r) => onYouTube(r.info)).length

  const toBin = async () => {
    setBusy(true)
    await moveToBin(link, [...picked], user)
    setHidden((h) => new Set([...h, ...picked]))
    await reloadBin()
    setBusy(false)
    toast(t("{n} video(s) moved to the bin: restore them from Bin within {d} days", { n: picked.size, d: BIN_DAYS }))
    stop()
  }

  return (
    <>
      <SectionHeader section="videos" active={filter} onTab={(k) => { setFilter(k as Filter); setAsking(false) }} tabs={[
        { key: "working", label: "Working on", icon: Hammer, count: rows.filter(IN.working).length },
        { key: "ready", label: "Ready", icon: CheckCircle2, count: rows.filter(IN.ready).length },
        { key: "uploaded", label: "On YouTube", icon: Upload, count: rows.filter(IN.uploaded).length },
        { key: "all", label: "All", icon: Clapperboard, count: rows.length },
        ...(bin.length || filter === "bin" ? [{ key: "bin", label: "Bin", icon: Trash2, count: bin.length }] : []),
      ]} />

      {filter !== "bin" && !picking && (
        <div className="flex gap-2">
          <Link href="/new" className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-brand px-4 font-bold text-white hover:bg-brand-dark">
            <PlusCircle className="size-5" aria-hidden /> <T>New video from Drive</T>
          </Link>
          {canDelete && rows.length > 0 && (
            <button type="button" onClick={() => setPicking(true)} className="flex min-h-12 items-center gap-2 rounded-2xl border-2 border-line bg-white px-4 font-semibold">
              <Trash2 className="size-5 text-red-700" aria-hidden /> <T>Select</T></button>
          )}
        </div>
      )}

      {picking && filter !== "bin" && (
        <section className="sticky top-2 z-10 flex flex-col gap-2 rounded-2xl border-2 border-red-200 bg-white p-3 shadow">
          <div className="flex flex-wrap items-center gap-2">
            <b className="text-sm">{t("{n} picked", { n: picked.size })}</b>
            <button type="button" onClick={() => setPicked(new Set(shown.map((r) => r.info.id)))} className="rounded-lg border border-line px-2.5 py-1.5 text-sm font-semibold"><T>Pick all shown</T></button>
            {gone.size > 0 && (
              <button type="button" onClick={() => setPicked(new Set(gone.keys()))} className="rounded-lg border-2 border-amber-400 bg-amber-50 px-2.5 py-1.5 text-sm font-semibold text-amber-900">
                {t("Pick the {n} with clips gone from Drive", { n: gone.size })}</button>
            )}
            <button type="button" onClick={stop} className="ml-auto rounded-lg border border-line px-2.5 py-1.5 text-sm font-semibold"><T>Cancel</T></button>
          </div>
          {!asking ? (
            <button type="button" disabled={!picked.size} onClick={() => setAsking(true)}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-700 px-3 font-bold text-white disabled:opacity-40">
              <Trash2 className="size-5" aria-hidden /> {t("Delete {n} video(s)", { n: picked.size })}</button>
          ) : (
            <div className="flex flex-col gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-950">
              <span>{t("They go to the bin for {d} days, then are deleted for good. The clips stay in Google Drive.", { d: BIN_DAYS })}</span>
              {live > 0 && <b>{t("{n} of them are on YouTube and stay there: delete them on YouTube first (in the Upload list) if you want them gone.", { n: live })}</b>}
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={toBin} className="rounded-lg bg-red-700 px-3 py-2 font-semibold text-white disabled:opacity-60"><T>Yes, delete</T></button>
                <button type="button" onClick={() => setAsking(false)} className="rounded-lg border border-line bg-white px-3 py-2 font-semibold"><T>No, keep them</T></button>
              </div>
            </div>
          )}
        </section>
      )}

      {shown.map((r) => {
        const g = gone.get(r.info.id)
        const note = g ? t(g.length === r.info.clips.length ? "Clips gone from Drive" : "{n} clip(s) gone from Drive", { n: g.length }) : undefined
        return picking
          ? <VideoCard key={r.info.id} row={r} note={note} picked={picked.has(r.info.id)} onPick={() => flip(r.info.id)} />
          : <VideoCard key={r.info.id} row={r} note={note} />
      })}
      {filter !== "bin" && !shown.length && (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">
          <T>{loading ? "Loading…" : filter === "working" ? "No videos being worked on. Start a new one." : "None yet."}</T>
        </p>
      )}

      {filter === "bin" && <Bin bin={bin} canDelete={canDelete} onChange={async (back) => {
        if (back) setHidden((h) => { const n = new Set(h); n.delete(back); return n })
        await reloadBin()
      }} />}
    </>
  )
}

function Bin({ bin, canDelete, onChange }: { bin: EpisodeInfo[]; canDelete: boolean; onChange: (restored?: string) => void }) {
  const { t, lang } = useT()
  const link = useLink()
  const toast = useToast()
  const [asking, setAsking] = useState<string | null>(null)
  const day = (d: Date | null) => d ? d.toLocaleDateString(lang === "ta" ? "ta-IN" : "en-GB", { day: "numeric", month: "short" }) : ""
  if (!bin.length) return <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted"><T>The bin is empty.</T></p>
  return (
    <>
      <p className="text-sm text-muted">{t("Deleted videos stay here for {d} days, then the laptop deletes them for good. The clips stay in Google Drive.", { d: BIN_DAYS })}</p>
      {bin.map((e) => (
        <section key={e.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-3">
          <b className="wrap-anywhere">{e.name}</b>
          <span className="text-sm text-muted">{t("Deleted on {a}; deleted for good on {b}", { a: day(e.deleted ? new Date(e.deleted.at) : null), b: day(goneOn(e)) })}</span>
          {canDelete && (asking !== e.id ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={async () => { await restoreFromBin(link, e.id); onChange(e.id); toast(t("Restored: it is back in Videos")) }}
                className="flex items-center gap-1 rounded-lg bg-leaf px-3 py-2 font-semibold text-white"><RotateCcw className="size-4" aria-hidden /> <T>Restore</T></button>
              <button type="button" onClick={() => setAsking(e.id)} className="rounded-lg border-2 border-red-200 px-3 py-2 font-semibold text-red-700"><T>Delete for good now</T></button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-2 text-sm text-red-950">
              <span><T>Its edit, previews and voice recordings are deleted and cannot be brought back.</T></span>
              <button type="button" onClick={async () => { setAsking(null); await deleteForGood(link, [e.id]); toast(t("The laptop is deleting it"), "info") }}
                className="rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white"><T>Yes, delete for good</T></button>
              <button type="button" onClick={() => setAsking(null)} className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold"><T>No</T></button>
            </div>
          ))}
        </section>
      ))}
      {canDelete && bin.length > 1 && (asking !== "_all" ? (
        <button type="button" onClick={() => setAsking("_all")}
          className="rounded-xl border-2 border-red-200 bg-white px-3 py-2 font-semibold text-red-700">{t("Empty the bin ({n})", { n: bin.length })}</button>
      ) : (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-2 text-sm text-red-950">
          <span>{t("All {n} are deleted for good and cannot be brought back.", { n: bin.length })}</span>
          <button type="button" onClick={async () => { setAsking(null); await deleteForGood(link, bin.map((e) => e.id)); toast(t("The laptop is emptying the bin"), "info") }}
            className="rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white"><T>Yes, delete for good</T></button>
          <button type="button" onClick={() => setAsking(null)} className="rounded-lg border border-line bg-white px-3 py-1.5 font-semibold"><T>No</T></button>
        </div>
      ))}
    </>
  )
}
