"use client"
/* All videos with their status, picture and next step (used by the Videos and Upload list screens). */
import Link from "next/link"
import { useEffect, useState } from "react"
import { useJson, useLink, useWatch } from "@/lib/app-context"
import { useT } from "@/lib/i18n"
import { listEpisodes } from "@/lib/episodes"
import { allJobs, type Job } from "@/lib/link"
import { STAGE_STYLE, videoStatus, type Status } from "@/lib/status"
import type { Build, ClipsFile, EpisodeInfo, Final } from "@/lib/types"

export interface VideoRow {
  info: EpisodeInfo
  status: Status
  thumb?: string
  final?: Final | null
}

export function useVideos(): [VideoRow[], boolean] {
  const link = useLink()
  const [clips] = useJson<ClipsFile>("clips.json")
  const [rows, setRows] = useState<VideoRow[]>([])
  const [loading, setLoading] = useState(true)
  useWatch("episodes/", async () => {
    // four requests in all, however many videos and jobs there are
    const [eps, jobs, buildList, finalList] = await Promise.all([listEpisodes(link), allJobs(link),
      link.readAll<Build>("episodes/", "/build.json"), link.readAll<Final>("episodes/", "/final.json")])
    const buildOf = new Map(buildList), finalOf = new Map(finalList)
    const builds = eps.map((e) => buildOf.get(`episodes/${e.id}/build.json`) ?? null)
    const finals = eps.map((e) => (e.status === "ready" || e.status === "uploaded" ? finalOf.get(`episodes/${e.id}/final.json`) ?? null : null))
    setRows(eps.map((info, i) => ({
      info, final: finals[i], status: videoStatus(info, jobs.filter((j: Job) => j.episode === info.id).reverse(), builds[i], finals[i]),
    })))
    setLoading(false)
  })
  // the first clip's picture, from the clip check
  const thumbs: Record<string, string> = {}
  for (const c of Object.values(clips?.days ?? {}).flat()) if (c.thumb) thumbs[c.src] = c.thumb
  return [rows.map((r) => ({ ...r, thumb: thumbs[r.info.clips[0]] })), loading]
}

/** One video in a list; with onPick it is a tick box for picking several (Videos → Select) instead of a link. */
export function VideoCard({ row, picked, onPick, note }: { row: VideoRow; picked?: boolean; onPick?: () => void; note?: string }) {
  const { t } = useT()
  const link = useLink()
  const [url, setUrl] = useState("")
  useEffect(() => {
    if (row.thumb) link.fileUrl(row.thumb).then(setUrl)
  }, [row.thumb, link])
  const body = (
    <>
      {onPick && (
        <span aria-hidden className={`flex size-6 shrink-0 items-center justify-center self-center rounded-md border-2 text-sm font-bold ${picked ? "border-red-700 bg-red-700 text-white" : "border-line bg-white"}`}>
          {picked ? "✓" : ""}</span>
      )}
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-200">
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-base font-bold text-ink">{row.info.name}</div>
        {row.info.lang === "en" && <span className="mr-1 inline-block rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800">English</span>}
        {row.info.parent && <span className="mr-1 inline-block rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">Short{row.info.score != null ? ` · ${row.info.score}` : ""}</span>}
        <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${STAGE_STYLE[row.status.stage]}`}>
          {t(row.status.label)}
        </span>
        <div className="mt-1 truncate text-sm text-muted">{t(row.status.hint)}</div>
        {note && <div className="mt-1 text-sm font-semibold text-amber-800">{note}</div>}
      </div>
      {!onPick && <span className="self-center text-xl text-muted">›</span>}
    </>
  )
  if (onPick) return (
    <button type="button" role="checkbox" aria-checked={!!picked} onClick={onPick}
      className={`flex gap-3 rounded-2xl border-2 bg-white p-3 text-left shadow-sm transition ${picked ? "border-red-700" : "border-line"}`}>{body}</button>
  )
  return (
    <Link href={`/episodes/${row.info.id}`} className="flex gap-3 rounded-2xl border border-line bg-white p-3 shadow-sm transition hover:border-brand">{body}</Link>
  )
}
