"use client"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { episodeJobs, type Job } from "@/lib/link"
import { Button, Card, dayLabel, timeAgo, Warn } from "@/components/ui"
import { useJson, useLink, useWatch } from "@/lib/app-context"
import { newJob } from "@/lib/link"
import type { ClipInfo, ClipsFile } from "@/lib/types"

export default function ClipsPage() {
  const link = useLink()
  const router = useRouter()
  const [clips] = useJson<ClipsFile>("clips.json")
  const [picked, setPicked] = useState<string[]>([])
  const [checks, setChecks] = useState<Job[]>([])
  useWatch("episodes/_app/jobs/", async () => setChecks(await episodeJobs(link, "_app")))
  const checking = checks.some((j) => j.state === "queued" || j.state === "running")
  const days = Object.entries(clips?.days ?? {})
  const toggle = (src: string) => setPicked((p) => (p.includes(src) ? p.filter((x) => x !== src) : [...p, src]))

  return (
    <>
      <Card title="Clips" right={
        <Button small kind="ghost" disabled={checking} onClick={async () => {
          await newJob(link, "_app", "scan")
          setChecks(await episodeJobs(link, "_app"))
        }}>{checking ? "Checking…" : "Check again"}</Button>}>
        <p className="text-sm text-muted">
          From Merry-Farms-Clips in Google Drive{clips?.scanned ? `, checked ${timeAgo(clips.scanned)} by ${clips.scanned_by}` : ""}.
          Pick clips, then make a video.
        </p>
        {clips?.error && <div className="mt-2"><Warn>{clips.error}</Warn></div>}
      </Card>

      {days.map(([day, items]) => (
        <Card key={day} title={dayLabel(day)} right={
          <Button small kind="ghost" onClick={() => setPicked((p) => [...new Set([...p, ...items.map((c) => c.src)])])}>Pick all</Button>}>
          <ul className="space-y-2">
            {items.map((c) => <ClipRow key={c.src} clip={c} on={picked.includes(c.src)} toggle={() => toggle(c.src)} />)}
          </ul>
        </Card>
      ))}
      {!days.length && <p className="text-muted">No clips found yet.</p>}

      {picked.length > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-10 mx-auto flex max-w-3xl items-center justify-between gap-2 bg-cream/95 px-4 py-3 shadow-lg">
          <span className="font-semibold">{picked.length} picked</span>
          <Button onClick={() => router.push(`/episodes/new?clips=${encodeURIComponent(picked.join("|"))}`)}>Make a video</Button>
        </div>
      )}
    </>
  )
}

function ClipRow({ clip, on, toggle }: { clip: ClipInfo; on: boolean; toggle: () => void }) {
  return (
    <li>
      <label className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${on ? "border-brand bg-brand/5" : "border-line"}`}>
        <input type="checkbox" checked={on} onChange={toggle} className="mt-1 h-5 w-5 accent-[#a8262b]" />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{clip.name}</div>
          <div className="text-sm text-muted">
            {clip.orientation === "portrait" ? "Upright (Short)" : clip.orientation === "landscape" ? "Sideways (long video)" : ""}
            {clip.seconds ? ` · ${Math.round(clip.seconds)} s` : ""}
            {clip.width ? ` · ${clip.width}×${clip.height}` : ""}
            {clip.recorded ? ` · filmed ${new Date(clip.recorded).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}
          </div>
          {clip.warnings.map((w) => <div key={w} className="mt-1 text-sm text-amber-800">⚠ {w}</div>)}
        </div>
      </label>
    </li>
  )
}
