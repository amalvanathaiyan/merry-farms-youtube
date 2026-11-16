"use client"
import { useEffect, useState } from "react"
import { Card } from "@/components/ui"
import { useLink } from "@/lib/app-context"
import type { Analysis, EpisodeInfo } from "@/lib/types"

/** The episode's clips with the pictures the laptop took of each (no AI). */
export function ClipsStrip({ info, analyses }: { info: EpisodeInfo; analyses: Record<string, Analysis> }) {
  const link = useLink()
  const [urls, setUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    ;(async () => {
      const out: Record<string, string> = {}
      for (const a of Object.values(analyses)) {
        const day = a.src.split(":")[1].split("/")[0]
        for (const p of a.pictures) out[p.file] = await link.fileUrl(`analysis/${day}/${p.file}`)
      }
      setUrls(out)
    })()
  }, [analyses, link])

  return (
    <Card title="Clips">
      <ul className="space-y-3">
        {info.clips.map((src) => {
          const a = analyses[src]
          return (
            <li key={src}>
              <div className="font-semibold">{src.split("/").pop()}</div>
              {a ? (
                <>
                  <div className="text-sm text-muted">
                    {a.orientation === "portrait" ? "Upright → Short" : "Sideways → long video"} · {Math.round(a.seconds)} s
                    · best part {a.best[0]}–{a.best[1]} s
                    {a.dark.length ? " · has dark parts" : ""}{a.shaky.length ? " · has shaky parts" : ""}
                    {a.speech.length ? " · someone speaks" : ""}
                  </div>
                  <div className="mt-2 flex gap-2 overflow-x-auto">
                    {a.pictures.map((p) => urls[p.file] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={p.file} src={urls[p.file]} alt={`${p.at} s`} className="h-28 rounded-lg object-cover" />
                    ))}
                  </div>
                </>
              ) : <div className="text-sm text-muted">A laptop is looking at it…</div>}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
