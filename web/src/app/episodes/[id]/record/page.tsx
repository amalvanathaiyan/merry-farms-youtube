"use client"
/* Record the voice-over: every piece in order, like a teleprompter. The line is shown big, the piece plays without
 * sound while you speak (3-2-1, then it starts with you), and stops by itself when the piece ends. Each take is
 * checked on the spot (too quiet, too loud, too long for the piece); listen, record again, or keep it and go on.
 * Kept takes go to the piece (episodes/<id>/rec/…, the piece's voice becomes "recorded"); the laptop cleans them when
 * it builds (hum, hiss and room noise down, the silence before the first word trimmed, level evened). Your own voice
 * costs nothing and needs no licence. */
import { ArrowLeft, Check, Mic, Play, RotateCcw, SkipForward, Square } from "lucide-react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { useToast } from "@/components/toast"
import { useJson, useLink } from "@/lib/app-context"
import { T, useT } from "@/lib/i18n"
import { newJob, type Job } from "@/lib/link"
import type { ClipInfo, ClipsFile, Edit, Segment } from "@/lib/types"

type Kind = "long" | "short"
interface Take { blob: Blob; url: string; seconds: number; peak: number; loud: number }

/** How a take sounds, measured in the browser: its loudest point and its average loudness while speaking. */
async function measure(blob: Blob): Promise<{ peak: number; loud: number; seconds: number }> {
  try {
    const ctx = new AudioContext()
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer())
    const d = buf.getChannelData(0)
    let peak = 0, sum = 0, n = 0
    for (let i = 0; i < d.length; i += 4) {
      const a = Math.abs(d[i])
      if (a > peak) peak = a
      if (a > 0.01) { sum += a * a; n++ } // only while there is sound
    }
    ctx.close()
    return { peak, loud: n ? Math.sqrt(sum / n) : 0, seconds: buf.duration }
  } catch {
    return { peak: 0.5, loud: 0.1, seconds: 0 }
  }
}

export default function RecordPage() {
  const { id } = useParams<{ id: string }>()
  const { t } = useT()
  const link = useLink()
  const toast = useToast()
  const base = `episodes/${id}`
  const [edit, reload] = useJson<Edit>(`${base}/edit.json`)
  const [clips] = useJson<ClipsFile>("clips.json")
  const kinds = (["long", "short"] as Kind[]).filter((k) => edit?.[k]?.segments?.length)
  const [kindPick, setKind] = useState<Kind | null>(null)
  const kind = kindPick ?? kinds[0] ?? "long"
  const segs = useMemo(() => edit?.[kind]?.segments ?? [], [edit, kind])
  const [i, setI] = useState(0)
  const seg: Segment | undefined = segs[i]
  const clipBySrc = useMemo(() => {
    const m: Record<string, ClipInfo> = {}
    for (const c of Object.values(clips?.days ?? {}).flat()) m[c.src] = c
    return m
  }, [clips])
  const clip = seg ? clipBySrc[seg.src] : undefined
  const span = seg ? Math.max(0.5, (seg.out ?? 0) - (seg.in ?? 0)) : 0

  const [url, setUrl] = useState("")
  useEffect(() => {
    if (clip?.proxy) link.fileUrl(clip.proxy).then(setUrl).catch(() => setUrl(""))
  }, [link, clip?.proxy])

  const video = useRef<HTMLVideoElement>(null)
  const rec = useRef<MediaRecorder | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [state, setState] = useState<"" | "count" | "rec" | "saving">("")
  const [left, setLeft] = useState(0)
  const [take, setTake] = useState<Take | null>(null)
  const [line, setLine] = useState<string | null>(null)
  const text = line ?? seg?.line ?? ""

  const goTo = (n: number) => { setI(Math.max(0, Math.min(segs.length - 1, n))); setTake(null); setLine(null) }

  const playPiece = () => {
    const v = video.current
    if (!v || !seg || clip?.kind === "photo") return
    v.muted = true
    v.currentTime = seg.in ?? 0
    v.play().catch(() => {})
  }
  const stopAtEnd = () => { const v = video.current; if (v && seg && v.currentTime >= (seg.out ?? 0)) v.pause() }

  const start = async () => {
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    } catch {
      toast(t("The microphone is not allowed: allow it for this site in the browser."), "problem")
      return
    }
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((x) => MediaRecorder.isTypeSupported?.(x)) ?? ""
    const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined)
    const parts: Blob[] = []
    r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
    r.onstop = async () => {
      stream.getTracks().forEach((x) => x.stop())
      video.current?.pause()
      if (timer.current) clearTimeout(timer.current)
      const blob = new Blob(parts, { type: r.mimeType || type || "audio/webm" })
      const m = await measure(blob)
      setTake({ blob, url: URL.createObjectURL(blob), ...m })
      setState("")
    }
    rec.current = r
    setTake(null)
    setState("count")
    for (let n = 3; n > 0; n--) {
      setLeft(n)
      await new Promise((ok) => setTimeout(ok, 700))
    }
    r.start()
    playPiece()
    setState("rec")
    timer.current = setTimeout(() => { if (r.state === "recording") r.stop() }, (span + 2.5) * 1000) // the piece's length and a little more
  }
  const stop = () => { if (rec.current?.state === "recording") rec.current.stop() }

  const keep = async () => {
    if (!take || !seg) return
    setState("saving")
    const ext = take.blob.type.includes("mp4") ? "m4a" : "webm"
    const name = `rec/${new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14)}-${kind}${i + 1}.${ext}`
    try {
      await link.writeFile(`${base}/${name}`, take.blob)
      const latest = (await link.readJson<Edit>(`${base}/edit.json`)) ?? {}
      const list = latest[kind]?.segments ?? []
      if (list[i]) {
        list[i] = { ...list[i], rec: name, voice_src: "recorded", ...(line !== null ? { line } : {}) }
        const from = latest.lines_from ?? { by: "none" as const }
        await link.writeJson(`${base}/edit.json`, { ...latest, [kind]: { ...latest[kind], segments: list },
          lines_from: from.by === "none" ? { by: "you" as const } : from })
      }
      if (!text.trim()) writeDown(name, i) // no written line: the laptop writes down what was said, for the subtitles
      await reload()
      toast(t("Kept"))
      setState("")
      if (i < segs.length - 1) goTo(i + 1)
      else setTake(null)
    } catch (e) {
      setState("")
      toast((e as Error).message, "problem")
    }
  }

  /** The laptop's speech model writes down a take (no AI); the words become the piece's line. */
  const writeDown = async (name: string, at: number) => {
    const jobId = await newJob(link, id, "transcribe", { rec: name })
    for (let n = 0; n < 60; n++) {
      await new Promise((r) => setTimeout(r, 3000))
      const j = await link.readJson<Job & { text?: string }>(`${base}/jobs/${jobId}.json`)
      if (j?.state === "done" && j.text) {
        const latest = (await link.readJson<Edit>(`${base}/edit.json`)) ?? {}
        const list = latest[kind]?.segments ?? []
        if (list[at] && !list[at].line?.trim()) {
          list[at] = { ...list[at], line: j.text }
          await link.writeJson(`${base}/edit.json`, { ...latest, [kind]: { ...latest[kind], segments: list } })
          await reload()
        }
        return
      }
      if (j?.state === "done" || j?.state === "failed") return
    }
  }

  const done = segs.filter((s) => s.rec).length
  const hint = take && (take.seconds && take.seconds < 0.6 ? "Very short: was anything said?"
    : take.loud < 0.03 ? "Too quiet: hold the phone closer (about a hand's width) or speak up."
    : take.peak > 0.98 ? "Too loud: it may crackle. Hold the phone a little further away."
    : take.seconds > span + 1.2 ? "Longer than the piece: the last picture is held while you finish. Fine, or say it a little quicker."
    : "")

  if (!edit) return <p className="text-muted"><T>{"Loading…"}</T></p>
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/episodes/${id}/editor`} className="flex items-center gap-1 font-semibold text-brand"><ArrowLeft className="size-4" aria-hidden /> <T>{"Editor"}</T></Link>
        <h1 className="mr-auto text-xl font-bold"><T>{"Record the voice-over"}</T></h1>
        {kinds.length > 1 && kinds.map((k) => (
          <button key={k} type="button" onClick={() => { setKind(k); goTo(0) }} aria-pressed={kind === k}
            className={`min-h-9 rounded-lg border-2 px-3 text-sm font-semibold ${kind === k ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>{k === "long" ? t("Video") : "Short"}</button>
        ))}
      </div>
      <p className="text-sm text-muted">{t("Your own voice: free, and the most natural for a family channel. {done} of {n} pieces recorded.", { done, n: segs.length })}</p>

      <div className="flex gap-1 overflow-x-auto pb-1">
        {segs.map((s, n) => (
          <button key={n} type="button" onClick={() => goTo(n)} aria-current={n === i}
            className={`flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg border-2 px-2 text-sm font-semibold ${n === i ? "border-brand bg-brand text-white" : s.rec ? "border-green-600 bg-green-50 text-green-800" : "border-line bg-white"}`}>
            {s.rec ? <Check className="size-4" aria-label={t("recorded")} /> : n + 1}
          </button>
        ))}
      </div>

      {seg && (
        <>
          <div className={`relative mx-auto w-full overflow-hidden rounded-2xl bg-black ${kind === "short" ? "aspect-9/16 max-w-64" : "aspect-video"}`}>
            {clip?.kind === "photo" ? (
              // eslint-disable-next-line @next/next/no-img-element
              url && <img src={url} alt="" className="size-full object-contain" />
            ) : (
              url && <video ref={video} src={`${url}#t=${seg.in ?? 0}`} muted playsInline preload="auto" onTimeUpdate={stopAtEnd} className="size-full object-cover" />
            )}
            <span className="absolute top-2 left-2 rounded bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">{t("Piece")} {i + 1}/{segs.length} · {span.toFixed(1)} s</span>
            {state === "count" && <span className="absolute inset-0 grid place-items-center bg-black/50 text-7xl font-extrabold text-white">{left}</span>}
            {state === "rec" && <span className="absolute top-2 right-2 animate-pulse rounded bg-red-700 px-2 py-0.5 text-xs font-bold text-white">● REC</span>}
          </div>

          <div className="rounded-2xl border-2 border-line bg-white p-4">
            {text.trim() ? (
              <p className="text-2xl leading-relaxed font-semibold text-ink">{text}</p>
            ) : (
              <p className="text-muted"><T>{"No line written for this piece: say what fits; the laptop writes down your words for the subtitles."}</T></p>
            )}
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer font-semibold text-brand"><T>{"Change the words"}</T></summary>
              <textarea value={text} onChange={(e) => setLine(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-line px-2 py-1.5" />
              <span className="text-xs text-muted">{t("About {s} s to say; the piece is {p} s.", { s: (text.trim().length / 12 + 0.4).toFixed(1), p: span.toFixed(1) })}</span>
            </details>
          </div>

          {take && (
            <div className={`flex flex-col gap-2 rounded-2xl p-3 text-sm ${hint ? "bg-amber-50 text-amber-900" : "bg-green-50 text-green-900"}`}>
              <audio src={take.url} controls className="w-full" />
              <span>{hint ? t(hint) : t("Sounds good.")} {take.seconds ? `(${take.seconds.toFixed(1)} s)` : ""}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {state === "rec" ? (
              <button type="button" onClick={stop} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-red-700 text-lg font-bold text-white">
                <Square className="size-5" aria-hidden /> <T>{"Stop"}</T></button>
            ) : take ? (
              <>
                <button type="button" onClick={keep} disabled={state === "saving"} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-green-700 text-lg font-bold text-white disabled:opacity-60">
                  <Check className="size-5" aria-hidden /> {state === "saving" ? t("Sending…") : i < segs.length - 1 ? t("Keep, next piece") : t("Keep")}</button>
                <button type="button" onClick={start} className="flex min-h-14 items-center gap-2 rounded-2xl border-2 border-line bg-white px-4 font-semibold">
                  <RotateCcw className="size-5" aria-hidden /> <T>{"Again"}</T></button>
              </>
            ) : (
              <button type="button" onClick={start} disabled={state !== ""} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-red-600 text-lg font-bold text-white disabled:opacity-60">
                <Mic className="size-5" aria-hidden /> {seg.rec ? t("Record again") : t("Record")}</button>
            )}
            {!take && state === "" && (
              <>
                <button type="button" onClick={playPiece} className="flex min-h-14 items-center gap-1.5 rounded-2xl border-2 border-line bg-white px-3 font-semibold"><Play className="size-5" aria-hidden /> <T>{"Watch"}</T></button>
                {seg.rec && <button type="button" onClick={async () => new Audio(await link.fileUrl(`${base}/${seg.rec}`)).play().catch(() => {})}
                  className="flex min-h-14 items-center gap-1.5 rounded-2xl border-2 border-line bg-white px-3 font-semibold"><T>{"Hear kept"}</T></button>}
                <button type="button" onClick={() => goTo(i + 1)} disabled={i >= segs.length - 1} className="flex min-h-14 items-center gap-1.5 rounded-2xl border-2 border-line bg-white px-3 font-semibold disabled:opacity-40">
                  <SkipForward className="size-5" aria-hidden /> <T>{"Skip"}</T></button>
              </>
            )}
          </div>
          <p className="text-xs text-muted"><T>{"Tip: a quiet room, phone a hand's width from your mouth, speak calmly. 3-2-1, then the piece starts with you and recording stops when it ends (or press Stop)."}</T></p>
        </>
      )}

      {done > 0 && (
        <button type="button" onClick={async () => { await newJob(link, id, "build"); toast(t("Sent to the laptop: building a draft with your voice"), "info") }}
          className="min-h-12 rounded-2xl bg-brand font-bold text-white"><T>{"Build a draft with my voice"}</T></button>
      )}
    </div>
  )
}
