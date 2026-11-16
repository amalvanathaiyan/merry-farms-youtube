"use client"
/* Clip check: every clip in Merry-Farms-Clips with its quality warnings (making a video starts from New). */
import Link from "next/link"
import { useEffect, useState } from "react"
import { Button, Card, dayLabel, timeAgo, Warn } from "@/components/ui"
import { useJson, useLink, useWatch } from "@/lib/app-context"
import { episodeJobs, newJob, type Job } from "@/lib/link"
import type { ClipInfo, ClipsFile } from "@/lib/types"

export default function ClipsPage() {
  const link = useLink()
  const [clips] = useJson<ClipsFile>("clips.json")
  const [checks, setChecks] = useState<Job[]>([])
  useWatch("episodes/_app/jobs/", async () => setChecks(await episodeJobs(link, "_app")))
  const checking = checks.some((j) => j.state === "queued" || j.state === "running")
  const days = Object.entries(clips?.days ?? {})

  return (
    <>
      <Card title="Clip check" right={
        <Button small kind="ghost" disabled={checking} onClick={async () => {
          await newJob(link, "_app", "scan")
          setChecks(await episodeJobs(link, "_app"))
        }}>{checking ? "Checking…" : "Check again"}</Button>}>
        <p className="text-sm text-muted">
          Every clip in Merry-Farms-Clips (Google Drive){clips?.scanned ? `, checked ${timeAgo(clips.scanned)} by ${clips.scanned_by}` : ""}.
          To make a video, use <Link href="/new" className="font-semibold text-brand">New</Link>.
        </p>
        {clips?.error && <div className="mt-2"><Warn>{clips.error}</Warn></div>}
      </Card>

      {days.map(([day, items]) => (
        <Card key={day} title={dayLabel(day)}>
          <ul className="space-y-2">{items.map((c) => <ClipRow key={c.src} clip={c} />)}</ul>
        </Card>
      ))}
      {!days.length && <p className="text-muted">No clips found yet.</p>}
    </>
  )
}

function ClipRow({ clip }: { clip: ClipInfo }) {
  const link = useLink()
  const [url, setUrl] = useState("")
  useEffect(() => {
    if (clip.thumb) link.fileUrl(clip.thumb).then(setUrl)
  }, [clip.thumb, link])
  return (
    <li className="flex gap-3 rounded-xl border border-line p-3">
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-200">
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold">{clip.name}</div>
        <div className="text-sm text-muted">
          {clip.orientation === "portrait" ? "Upright (Short)" : clip.orientation === "landscape" ? "Sideways (long video)" : ""}
          {clip.seconds ? ` · ${Math.round(clip.seconds)} s` : ""}
          {clip.width ? ` · ${clip.width}×${clip.height}` : ""}
        </div>
        {clip.warnings.map((w) => <div key={w} className="mt-1 text-sm text-amber-800">⚠ {w}</div>)}
        {!clip.warnings.length && <div className="mt-1 text-sm text-green-700">✓ good</div>}
      </div>
    </li>
  )
}
