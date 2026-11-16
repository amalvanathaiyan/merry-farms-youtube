"use client"
/* The latest build's previews per channel, the thumbnails, and notes pinned to a moment of the video. */
import { useEffect, useRef, useState } from "react"
import { Button, Card, fmtTime, timeAgo } from "@/components/ui"
import { useApp, useJson, useLink } from "@/lib/app-context"
import { now } from "@/lib/link"
import type { Build, FeedbackNote } from "@/lib/types"

const CHANNEL = { merryfarms: "Merry Farms", nivajoynithin: "NivaJoyNithin" } as Record<string, string>

export function PreviewCard({ id }: { id: string }) {
  const link = useLink()
  const { user } = useApp()
  const base = `episodes/${id}`
  const [build] = useJson<Build>(`${base}/build.json`)
  const [notesFile, reloadNotes] = useJson<{ notes: FeedbackNote[] }>(`${base}/feedback.json`)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [tab, setTab] = useState<string>("")
  const [note, setNote] = useState("")
  const video = useRef<HTMLVideoElement>(null)

  const previews = (build?.files ?? []).filter((f) => f.endsWith("-preview.mp4"))
  const thumbs = (build?.files ?? []).filter((f) => f.endsWith("-thumbnail.png"))
  useEffect(() => {
    if (!build) return
    ;(async () => {
      const out: Record<string, string> = {}
      for (const f of build.files) out[f] = `${await link.fileUrl(`${base}/out/${f}`)}${link.kind === "local" ? `?v=${build.version}` : ""}`
      setUrls(out)
      setTab((t) => t || build.files.find((f) => f.endsWith("-preview.mp4")) || "")
    })()
  }, [build, link, base])

  if (!build) return <Card title="Preview"><p className="text-muted">Build the videos to see them here.</p></Card>
  const [channel, kind] = tab.replace("-preview.mp4", "").split("-")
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
    <Card title="Preview" right={<span className="text-sm text-muted">version {build.version} · {timeAgo(build.built)} · {build.laptop}</span>}>
      <div className="mb-3 flex flex-wrap gap-2">
        {previews.map((f) => {
          const [c, k] = f.replace("-preview.mp4", "").split("-")
          return (
            <button key={f} onClick={() => setTab(f)}
              className={`rounded-full px-3 py-1 text-sm font-semibold ${tab === f ? "bg-brand text-white" : "bg-white border border-line"}`}>
              {CHANNEL[c] ?? c} · {k === "short" ? "Short" : "long"}
            </button>
          )
        })}
      </div>
      {tab && urls[tab] && (
        <video ref={video} key={urls[tab]} src={urls[tab]} controls playsInline
          className={`mx-auto rounded-xl bg-black ${kind === "short" ? "max-h-[70vh]" : "w-full"}`} />
      )}

      <div className="mt-3 flex gap-2">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="A note for this moment, e.g. cut the start"
          className="min-w-0 flex-1 rounded-xl border border-line px-3 py-2" />
        <Button disabled={!note.trim()} onClick={addNote}>Add note</Button>
      </div>
      {notes.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {notes.map((n) => (
            <li key={n.id} className={`flex items-start gap-2 ${n.done ? "text-muted line-through" : ""}`}>
              <input type="checkbox" checked={!!n.done} onChange={() => toggleDone(n)} className="mt-1 accent-[#a8262b]" />
              <button className="font-semibold text-brand" onClick={() => {
                setTab(`${n.channel}-${n.kind}-preview.mp4`)
                setTimeout(() => { if (video.current) video.current.currentTime = n.at }, 300)
              }}>{fmtTime(n.at)}</button>
              <span>{n.text} <span className="text-xs text-muted">({CHANNEL[n.channel]} {n.kind}, v{n.version})</span></span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-muted">Make the changes in the script above and build again. Asking Claude to apply typed notes comes next.</p>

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
