"use client"
/* Download for YouTube: the full-quality videos (made when a video is marked ready) with their thumbnails, and the
 * title, description and tags to paste into YouTube Studio, for uploading by hand (a studio whose laptop cannot
 * upload to YouTube yet). The big files never go online: they are downloaded from the laptop that made them, so this
 * works in the app opened on that laptop (tools/worker.py downloadable, tools/localfiles.py ?dl=1). */
import { Check, Copy, Download } from "lucide-react"
import { useEffect, useState } from "react"
import { Card } from "@/components/ui"
import { useApp, useJson } from "@/lib/app-context"
import { useChannels } from "@/lib/channels"
import { localUrl } from "@/lib/file-access"
import { T, useT } from "@/lib/i18n"
import type { Final } from "@/lib/types"

const mb = (b?: number) => (b ? (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`) : "")

export function DownloadCard({ id }: { id: string }) {
  const { base } = useApp()
  const { t } = useT()
  const [channels] = useChannels()
  const [final] = useJson<Final>(`episodes/${id}/final.json`)
  const [addr, setAddr] = useState<Record<string, string> | null>(null)
  const dl = final?.download

  useEffect(() => {
    if (!dl || !base || !final) return
    let gone = false
    const note = { local: true, laptop: final.laptop }
    Promise.all(dl.files.map(async (f) => [f, (await localUrl(`${dl.path}/${f}`, note, base.readJson)) ?? ""] as const))
      .then((pairs) => { if (!gone) setAddr(Object.fromEntries(pairs)) })
    return () => { gone = true }
  }, [dl, base, final])

  if (!final || !dl) return null
  const here = addr && Object.values(addr).some(Boolean)
  const videos = dl.files.filter((f) => f.endsWith(".mp4"))
  const name = (ch: string) => channels.find((c) => c.id === ch)?.name ?? ch

  return (
    <Card>
      <h2 className="flex items-center gap-2 text-lg font-bold"><Download className="size-5 text-brand" aria-hidden /> <T>{"Download for YouTube"}</T></h2>
      {addr === null && <p className="mt-2 text-sm text-muted"><T>{"Looking for the laptop…"}</T></p>}
      {addr !== null && !here && (
        <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          {t("The full-quality videos stay on {laptop}. Open this app on that laptop (with it switched on) to download them.", { laptop: final.laptop })}
        </p>
      )}
      {here && (
        <div className="mt-3 flex flex-col gap-4">
          {videos.map((f) => {
            const m = f.match(/^(.+)-(long|short)\.mp4$/)
            const ch = m?.[1] ?? ""
            const kind = m?.[2] ?? "long"
            const thumb = `${ch}-thumbnail.png`
            const words = dl.youtube?.[f]
            return (
              <div key={f} className="flex flex-col gap-2 rounded-xl border border-line p-3">
                <div className="font-semibold">{name(ch)} · {kind === "short" ? "Short" : t("long video")} <span className="font-normal text-muted">{mb(final.sizes?.[f])}</span></div>
                <div className="flex flex-wrap gap-2">
                  {addr?.[f] && (
                    <a href={`${addr[f]}&dl=1`} className="flex min-h-11 items-center gap-2 rounded-xl bg-brand px-4 font-semibold text-white">
                      <Download className="size-5" aria-hidden /> <T>{"Download the video"}</T></a>
                  )}
                  {kind === "long" && addr?.[thumb] && (
                    <a href={`${addr[thumb]}&dl=1`} className="flex min-h-11 items-center gap-2 rounded-xl border-2 border-line px-4 font-semibold">
                      <Download className="size-5" aria-hidden /> <T>{"Thumbnail"}</T></a>
                  )}
                </div>
                {words && (
                  <div className="flex flex-col gap-1.5 text-sm">
                    <CopyLine label={t("Title")} text={words.title} />
                    <CopyLine label={t("Description")} text={words.description} long />
                    {words.tags.length > 0 && <CopyLine label={t("Tags")} text={words.tags.join(", ")} />}
                  </div>
                )}
              </div>
            )
          })}
          <p className="text-xs text-muted">
            <T>{"In YouTube Studio: Create → Upload videos → choose the downloaded video, paste the title and description, add the thumbnail (long videos), then publish. Shorts: upload the Short the same way; YouTube sees it is upright and short."}</T>
          </p>
        </div>
      )}
    </Card>
  )
}

function CopyLine({ label, text, long }: { label: string; text: string; long?: boolean }) {
  const { t } = useT()
  const [done, setDone] = useState(false)
  return (
    <div className="flex items-start gap-2 rounded-lg bg-cream p-2">
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold text-muted">{label}</div>
        <div className={`wrap-anywhere whitespace-pre-line ${long ? "line-clamp-3" : ""}`}>{text}</div>
      </div>
      <button type="button" aria-label={t("Copy")} title={t("Copy")}
        onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500) }}
        className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-white">
        {done ? <Check className="size-4 text-green-700" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      </button>
    </div>
  )
}
