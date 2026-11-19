"use client"
/* Several Shorts from one video (tools/worker.py make_shorts): the laptop finds the best moments that do not overlap,
 * scores them, and makes each its own short-only video with its own draft, editor, captions and upload per channel.
 * Shown on a video with a long version; lists the Shorts already made from it. */
import { Scissors } from "lucide-react"
import { useState } from "react"
import { useToast } from "@/components/toast"
import { Button, Card } from "@/components/ui"
import { VideoCard, useVideos } from "@/components/videos"
import { useLink } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import { newJob, type Job } from "@/lib/link"

export function MoreShortsCard({ id, jobs }: { id: string; jobs: Job[] }) {
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const [rows] = useVideos()
  const [count, setCount] = useState(3)
  const [length, setLength] = useState(35)
  const mine = rows.filter((r) => r.info.parent === id).sort((a, b) => (b.info.score ?? 0) - (a.info.score ?? 0))
  const busy = jobs.some((j) => j.type === "make_shorts" && (j.state === "queued" || j.state === "running"))
  const last = jobs.filter((j) => j.type === "make_shorts").at(-1)
  return (
    <Card title={<span className="flex items-center gap-2"><Scissors className="size-5 text-brand" aria-hidden /> <T>{"Shorts from this video"}</T></span>}>
      <p className="text-sm text-muted"><T>{"The laptop finds the liveliest moments that do not overlap (movement, light, people talking), scores them, and makes each one its own Short: a draft you can edit, approve per channel and upload. No AI, free."}</T></p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="block text-sm"><span className="font-semibold"><T>{"How many"}</T></span>
          <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="mt-1 block rounded-lg border border-line bg-white px-2 py-2">
            {[1, 2, 3, 4, 5, 6, 8].map((n) => <option key={n} value={n}>{n}</option>)}
          </select></label>
        <label className="block text-sm"><span className="font-semibold"><T>{"About how long"}</T></span>
          <select value={length} onChange={(e) => setLength(Number(e.target.value))} className="mt-1 block rounded-lg border border-line bg-white px-2 py-2">
            {[20, 30, 35, 45, 55].map((n) => <option key={n} value={n}>{n} s</option>)}
          </select></label>
        <Button disabled={busy} onClick={async () => {
          await newJob(link, id, "make_shorts", { count: String(count), target: String(length) })
          toast(t("Sent to the laptop: finding the best moments"), "info")
        }}>{busy ? t("Finding the moments…") : t("Make Shorts")}</Button>
      </div>
      {busy && last?.message && <p className="mt-2 text-sm text-muted">{last.message}</p>}
      {last?.state === "failed" && <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-800">{last.message}</p>}
      {mine.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          <b className="text-sm">{t("Made from this video")} ({mine.length})</b>
          {mine.map((r) => (
            <div key={r.info.id} className="flex flex-col gap-0.5">
              <span className="px-1 text-xs font-semibold text-muted">
                {t("Score")} {r.info.score ?? "–"}/100{r.info.moment_at != null ? ` · ${t("from")} ${Math.floor(r.info.moment_at / 60)}:${String(Math.floor(r.info.moment_at % 60)).padStart(2, "0")}` : ""}
              </span>
              <VideoCard row={r} />
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
