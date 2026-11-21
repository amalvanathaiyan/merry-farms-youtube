"use client"
/* The latest build's previews per channel, the thumbnails, and notes pinned to a moment of the video. */
import { useEffect, useRef, useState } from "react"
import { T, useT } from "@/lib/i18n"
import { Button, Card, fmtTime, timeAgo } from "@/components/ui"
import { useApp, useJson, useLink } from "@/lib/app-context"
import { ageSeconds, now, type Job } from "@/lib/link"
import { useChannels } from "@/lib/channels"
import type { Status } from "@/lib/status"
import type { Build, FeedbackNote } from "@/lib/types"


export function PreviewCard({ id, status }: { id: string; status: Status }) {
  const [channels] = useChannels()
  const CHANNEL = Object.fromEntries(channels.map((c) => [c.id, c.name])) as Record<string, string>
  const link = useLink()
  const { user } = useApp()
  const base = `episodes/${id}`
  const [build] = useJson<Build>(`${base}/build.json`)
  const [notesFile, reloadNotes] = useJson<{ notes: FeedbackNote[] }>(`${base}/feedback.json`)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [chosen, setTab] = useState<string>("")
  const [note, setNote] = useState("")
  const video = useRef<HTMLVideoElement>(null)

  const previews = (build?.files ?? []).filter((f) => f.endsWith("-preview.mp4"))
  const tab = chosen && previews.includes(chosen) ? chosen : previews[0] ?? "" // the first channel's until one is chosen
  const thumbs = (build?.files ?? []).filter((f) => f.endsWith("-thumbnail.png"))
  useEffect(() => {
    if (!build) return
    let gone = false
    // every file at once, each shown as soon as its address is ready (the chosen video first)
    for (const f of build.files) {
      link.fileUrl(`${base}/out/${f}`).then((u) => {
        if (!gone) setUrls((all) => ({ ...all, [f]: u ? `${u}${link.kind === "local" ? `?v=${build.version}` : ""}` : "" }))
      }).catch(() => { if (!gone) setUrls((all) => ({ ...all, [f]: "" })) })
    }
    return () => { gone = true }
  }, [build, link, base])

  if (!build) {
    return (
      <Card>
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          {(status.stage === "building" || status.stage === "waiting") && <span className="h-10 w-10 animate-spin rounded-full border-4 border-brand-soft border-t-brand" />}
          <p className="font-semibold">{status.label}</p>
          {status.stage === "building" ? <BuildProgress job={status.job} /> : <p className="max-w-xs text-sm text-muted">{status.hint}</p>}
        </div>
      </Card>
    )
  }
  const [channel, kind] = splitName(tab)
  const notes = notesFile?.notes ?? []

  const addNote = async () => {
    const at = video.current?.currentTime ?? 0
    const n: FeedbackNote = { id: Math.random().toString(36).slice(2, 8), version: build.version, channel, kind: kind as "long" | "short",
      at: Math.round(at * 10) / 10, text: note.trim(), by: user ?? "", made: now() }
    await link.writeJson(`${base}/feedback.json`, { notes: [...notes, n] })
    setNote("")
    reloadNotes()
  }
  const toggleDone = async (n: FeedbackNote) => {
    await link.writeJson(`${base}/feedback.json`, { notes: notes.map((x) => (x.id === n.id ? { ...x, done: !x.done } : x)) })
    reloadNotes()
  }

  return (
    <Card>
      {(status.stage === "building" || status.stage === "waiting") && (
        <div className="mb-3 rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900">
          <T>{status.stage === "building" ? "A new version is being made. This is the previous one." : "A new version is waiting for the laptop. This is the previous one."}</T>
          {status.stage === "building" && <BuildProgress job={status.job} />}
        </div>
      )}
      <div className="mb-3 flex flex-wrap gap-2">
        {previews.map((f) => {
          const [c, k] = splitName(f)
          return (
            <button key={f} onClick={() => setTab(f)}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${tab === f ? "bg-brand text-white" : "border border-line bg-white"}`}>
              {CHANNEL[c] ?? c} · {k === "short" ? "Short" : "long video"}
            </button>
          )
        })}
      </div>
      {tab && urls[tab] && (
        <video ref={video} key={urls[tab]} src={urls[tab]} controls playsInline
          className={`mx-auto rounded-xl bg-black ${kind === "short" ? "max-h-[70vh]" : "w-full"}`} />
      )}
      {tab && urls[tab] === undefined && (
        <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-xl bg-ink text-sm text-white/80">
          <span className="size-8 animate-spin rounded-full border-4 border-white/20 border-t-white" /><T>{"Loading the video…"}</T>
        </div>
      )}
      {tab && urls[tab] === "" && (
        <p className="rounded-xl bg-amber-50 p-4 text-center text-sm text-amber-900"><T>{"This draft is kept on the laptop. Open the app on that laptop to watch it, or switch on small copies for phones in Settings."}</T></p>
      )}

      <p className="mt-2 text-center text-xs text-muted">
        {build.draft ? "Quick draft (720p) " : ""}version {build.version} · made {timeAgo(build.built)} on {build.laptop}
        {build.draft ? " · the full quality is made when you mark it ready" : ""}
      </p>
      <div className="mt-4 flex gap-2">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="A note for this moment, e.g. cut the start"
          className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2" />
        <Button disabled={!note.trim()} onClick={addNote}><T>{"Add note"}</T></Button>
      </div>
      {notes.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {notes.map((n) => (
            <li key={n.id} className={`flex items-start gap-2 ${n.done ? "text-muted line-through" : ""}`}>
              <input type="checkbox" checked={!!n.done} onChange={() => toggleDone(n)} className="mt-1" />
              <button className="font-semibold text-brand" onClick={() => {
                setTab(`${n.channel}-${n.kind}-preview.mp4`)
                setTimeout(() => { if (video.current) video.current.currentTime = n.at }, 300)
              }}>{fmtTime(n.at)}</button>
              <span>{n.text} <span className="text-xs text-muted">({CHANNEL[n.channel]} {n.kind}, v{n.version})</span></span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-muted"><T>{"Notes are reminders for you and the family. To change the video, use the Edit tab."}</T></p>

      {thumbs.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {thumbs.map((t) => urls[t] && (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={t} src={urls[t]} alt={t} className="rounded-lg border border-line" />
          ))}
        </div>
      )}
    </Card>
  )
}

/** How far the build is: a bar with the percent, what the laptop is doing and for how long. */
export function BuildProgress({ job }: { job?: Job }) {
  const { t } = useT()
  const pct = job?.percent
  const mins = job?.claimed ? Math.max(0, Math.round(ageSeconds(job.claimed) / 60)) : null
  return (
    <div className="mt-2 w-full max-w-sm text-left">
      <div className="h-3 overflow-hidden rounded-full bg-white ring-1 ring-sky-200" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined}>
        <div className={`h-full rounded-full bg-brand transition-all ${pct == null ? "w-1/4 animate-pulse" : ""}`} style={pct == null ? undefined : { width: `${Math.max(3, pct)}%` }} />
      </div>
      <p className="mt-1 flex justify-between gap-2 text-xs text-muted">
        <span>{job?.message ?? t("starting")}</span>
        <span className="shrink-0 tabular-nums">{pct != null ? `${pct}%` : ""}{mins != null ? ` · ${t("{n} min", { n: mins })}` : ""}</span>
      </p>
    </div>
  )
}

/** "merryfarms-short-preview.mp4" → ["merryfarms", "short"] (a channel id may itself contain "-"). */
function splitName(f: string): [string, string] {
  const m = /^(.*)-(long|short)-preview\.mp4$/.exec(f)
  return m ? [m[1], m[2]] : [f, ""]
}
