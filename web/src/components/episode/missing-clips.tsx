"use client"
/* Clips this video uses that are no longer in Google Drive (moved, renamed or deleted there): said plainly at the top
 * of the video, with what happens (builds leave them out) and what to do (take them out for good, or look again). */
import { AlertTriangle } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { useToast } from "@/components/toast"
import { useJson, useLink } from "@/lib/app-context"
import { useT } from "@/lib/i18n"
import { newJob } from "@/lib/link"
import type { ClipsFile, Edit, EpisodeInfo } from "@/lib/types"
import { DeleteVideo } from "./delete-video"

export function MissingClips({ id, info }: { id: string; info: EpisodeInfo }) {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const base = `episodes/${id}`
  const [edit, reloadEdit] = useJson<Edit>(`${base}/edit.json`)
  const [clips] = useJson<ClipsFile>("clips.json")
  const [busy, setBusy] = useState(false)
  if (!edit || !clips || info.deleted) return null
  const known = new Set(Object.values(clips.days ?? {}).flat().map((c) => c.src))
  const used = [...(edit.long?.segments ?? []), ...(edit.short?.segments ?? [])].map((s) => s.src)
  const missing = [...new Set(used.filter((s) => s.startsWith("drive:") && !known.has(s)))]
  if (!missing.length) return null
  const all = missing.length === new Set(used).size
  const names = missing.map((m) => m.split("/").pop()).join(", ")

  const takeOut = async () => {
    setBusy(true)
    const latest = (await link.readJson<Edit>(`${base}/edit.json`)) ?? {}
    const next: Edit = { ...latest }
    for (const k of ["long", "short"] as const) {
      const segs = (latest[k]?.segments ?? []).filter((s) => !missing.includes(s.src))
      if (latest[k]) { if (segs.length) next[k] = { ...latest[k]!, segments: segs }; else delete next[k] }
    }
    await link.writeJson(`${base}/edit.json`, next)
    const info = await link.readJson<EpisodeInfo>(`${base}/episode.json`)
    if (info) await link.writeJson(`${base}/episode.json`, { ...info, clips: info.clips.filter((c) => !missing.includes(c)) })
    await reloadEdit()
    setBusy(false)
    toast(t("Taken out: build again to see the video without them"))
  }

  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
      <b className="flex items-center gap-2"><AlertTriangle className="size-5 shrink-0" aria-hidden />
        {t(all ? "This video's clips are no longer in Google Drive" : "{n} clip(s) of this video are no longer in Google Drive", { n: missing.length })}</b>
      <span className="wrap-anywhere">{names}</span>
      <span>{t(all ? "They were moved, renamed or deleted in Drive, so the video cannot be built. Add other clips in the editor, or delete this video."
        : "They were moved, renamed or deleted in Drive. Builds leave those pieces out; the rest of the video is made as usual.")}</span>
      <div className="flex flex-wrap gap-2">
        {all ? (
          <>
            <Link href={`/episodes/${id}/editor`} className="rounded-xl bg-amber-700 px-3 py-2 font-semibold text-white">{t("Add other clips")}</Link>
            <DeleteVideo info={info} strong />
          </>
        ) : (
          <button type="button" disabled={busy} onClick={takeOut} className="rounded-xl bg-amber-700 px-3 py-2 font-semibold text-white disabled:opacity-60">{t("Take them out of this video")}</button>
        )}
        <button type="button" onClick={async () => { await newJob(link, "_app", "scan"); toast(t("Checking Drive again"), "info") }}
          className="rounded-xl border-2 border-amber-400 bg-white px-3 py-2 font-semibold">{t("Check Drive again")}</button>
      </div>
    </section>
  )
}
