"use client"
/* Cut-out thumbnail (Details): tap the chick, hen or person on one of the three thumbnail pictures; at the next
 * build the laptop lifts exactly that subject out with SAM 2 (free, Apache 2.0; tools/sam_runner.py) and shows it big
 * with a white outline over the blurred picture (tools/make_video.py build_thumbnail). Pictures come from the last
 * build (thumb-frame-<n>.jpg, the plain frame without titles). */
import { Scissors } from "lucide-react"
import { useEffect, useState } from "react"
import { Card } from "@/components/ui"
import { useLink } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import type { Build, Edit } from "@/lib/types"

type Cut = NonNullable<NonNullable<Edit["thumbnail"]>["cut"]>

export function CutoutCard({ id, build, cut, onChange }: { id: string; build: Build | null; cut?: Cut; onChange: (c: Cut | undefined) => void }) {
  const { t } = useT()
  const link = useLink()
  const frames = (build?.files ?? []).filter((f) => /^thumb-frame-\d\.jpg$/.test(f)).sort()
  const [pick, setPick] = useState<number>(cut?.choice ?? 1)
  const [urls, setUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    ;(async () => {
      const out: Record<string, string> = {}
      for (const f of frames) out[f] = `${await link.fileUrl(`episodes/${id}/out/${f}`)}${link.kind === "local" ? `?v=${build?.version}` : ""}`
      setUrls(out)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build?.version, link, id, frames.join()])
  const file = `thumb-frame-${pick}.jpg`
  const tap = (e: React.MouseEvent<HTMLImageElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onChange({ choice: pick, x: Math.round(((e.clientX - r.left) / r.width) * 1000) / 1000, y: Math.round(((e.clientY - r.top) / r.height) * 1000) / 1000 })
  }
  return (
    <Card title="Cut-out thumbnail">
      <p className="text-sm text-muted"><T>{"Tap the chick, hen or person to lift out on the thumbnail: it is shown big with a white outline over the blurred picture. Tap exactly on it (a tap on the floor lifts out floor). It shows at the next build."}</T></p>
      {!frames.length ? (
        <p className="mt-2 text-sm text-muted"><T>{"The pictures appear here after the next build of the long video."}</T></p>
      ) : (
        <>
          <div className="mt-2 flex gap-2" role="radiogroup" aria-label={t("Which thumbnail")}>
            {frames.map((f) => {
              const n = Number(f.match(/(\d)\.jpg$/)![1])
              return <button key={f} type="button" role="radio" aria-checked={pick === n} onClick={() => setPick(n)}
                className={`min-h-9 rounded-lg border-2 px-3 text-sm font-semibold ${pick === n ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>{t("Choice {n}", { n })}</button>
            })}
          </div>
          {urls[file] && (
            <div className="relative mt-2 overflow-hidden rounded-xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={urls[file]} alt={t("Thumbnail picture: tap the subject")} onClick={tap} className="w-full cursor-crosshair" />
              {cut && cut.choice === pick && (
                <span aria-hidden className="pointer-events-none absolute size-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white bg-brand/60 shadow"
                  style={{ left: `${cut.x * 100}%`, top: `${cut.y * 100}%` }} />
              )}
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            {cut ? (
              <>
                <span className="flex items-center gap-1 font-semibold text-green-800"><Scissors className="size-4" aria-hidden /> {t("Cut-out on choice {n}", { n: cut.choice })}</span>
                <button type="button" onClick={() => onChange(undefined)} className="rounded-lg border border-line px-2.5 py-1 font-semibold"><T>{"No cut-out"}</T></button>
              </>
            ) : <span className="text-muted"><T>{"No cut-out: the usual thumbnail."}</T></span>}
          </div>
          <p className="mt-1 text-xs text-muted"><T>{"Choose that same choice as the channel's thumbnail above to use it."}</T></p>
        </>
      )}
    </Card>
  )
}
