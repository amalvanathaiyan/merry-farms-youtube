"use client"
/* The editor: a full screen for one video. Plays the real clips (small copies made by the laptop), trims by watching
 * ("Start here", "End here", "Split here"), a timeline of the pieces, and for the chosen piece its voice-over line
 * (hear it before building), speed, the clip's sound, and text on screen. Saves into edit.json; "Save and build a
 * draft" asks the laptop for a quick version to watch. */
import {
  ArrowLeft, ArrowRight, ChevronLeft, Copy, Pause, Play, Plus, Rewind, Scissors, FastForward, Trash2, Volume2,
} from "lucide-react"
import Link from "next/link"
import { T, useT } from "@/lib/i18n"
import { useParams } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { useToast } from "@/components/toast"
import { useJson, useLink } from "@/lib/app-context"
import { newJob, type Job } from "@/lib/link"
import type { ClipInfo, ClipsFile, Edit, EpisodeInfo, Segment } from "@/lib/types"

type Kind = "long" | "short"
const WORDS_PER_SECOND = 1.5

export default function EditorPage() {
  const { id } = useParams<{ id: string }>()
  const link = useLink()
  const toast = useToast()
  const base = `episodes/${id}`
  const [saved, reload, loadingEdit] = useJson<Edit>(`${base}/edit.json`)
  const [info] = useJson<EpisodeInfo>(`${base}/episode.json`)
  const [clips] = useJson<ClipsFile>("clips.json")
  const [draft, setDraft] = useState<Edit | null>(null)
  const edit = draft ?? saved
  const [kind, setKind] = useState<Kind | null>(null)
  const k: Kind = kind ?? (edit?.long ? "long" : "short")
  const segs = edit?.[k]?.segments ?? []
  const [sel, setSel] = useState(0)
  const seg = segs[Math.min(sel, Math.max(0, segs.length - 1))]
  const [busy, setBusy] = useState(false)

  const clipBySrc = useMemo(() => {
    const m: Record<string, ClipInfo> = {}
    for (const c of Object.values(clips?.days ?? {}).flat()) m[c.src] = c
    return m
  }, [clips])

  const change = (fn: (segs: Segment[]) => Segment[]) => {
    const copy = structuredClone(edit ?? {}) as Edit
    const next = fn([...(copy[k]?.segments ?? [])])
    if (next.length) copy[k] = { segments: next }
    else delete copy[k]
    setDraft(copy)
  }
  const setSeg = (patch: Partial<Segment>) => change((s) => s.map((x, i) => (i === sel ? { ...x, ...patch } : x)))

  const save = async (andBuild: boolean) => {
    setBusy(true)
    if (draft) {
      const latest = (await link.readJson<Edit>(`${base}/edit.json`)) ?? {}
      await link.writeJson(`${base}/edit.json`, { ...latest, long: draft.long, short: draft.short })
      await reload()
      setDraft(null)
    }
    if (andBuild) await newJob(link, id, "build")
    setBusy(false)
    toast(andBuild ? "Saved; the laptop is building a draft" : "Saved")
  }

  if (!loadingEdit && !edit) {
    return (
      <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">
        Nothing to edit yet: the laptop makes the first version when the video is built.{" "}
        <Link href={`/episodes/${id}`} className="font-semibold text-brand underline"><T>{"Back to the video"}</T></Link>
      </p>
    )
  }
  if (!edit || !info) return <p className="text-muted"><T>{"Loading…"}</T></p>
  const total = segs.reduce((t, s) => t + Math.max((s.out - s.in) / (s.speed || 1), words(s.line) / WORDS_PER_SECOND + 0.65), 0)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/episodes/${id}?tab=edit`} className="flex h-10 items-center gap-1 font-semibold text-brand"><ChevronLeft className="size-5" aria-hidden />{info.name}</Link>
        <span className={`text-sm font-semibold ${draft ? "text-amber-700" : "text-muted"}`}>{draft ? "not saved" : "saved"}</span>
      </div>

      {edit.long && edit.short && (
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-white p-1">
          {(["long", "short"] as Kind[]).map((x) => (
            <button key={x} type="button" onClick={() => { setKind(x); setSel(0) }}
              className={`rounded-xl py-2 font-semibold ${k === x ? "bg-brand text-white" : "text-muted"}`}>{x === "long" ? "Long video" : "Short"}</button>
          ))}
        </div>
      )}

      {seg ? <Player seg={seg} clip={clipBySrc[seg.src]} k={k}
        onIn={(t) => setSeg({ in: t })} onOut={(t) => setSeg({ out: t })}
        onSplit={(t) => {
          if (t <= seg.in + 0.5 || t >= seg.out - 0.5) { toast("Move inside the piece to split it", "info"); return }
          change((s) => [...s.slice(0, sel), { ...seg, out: round(t) }, { ...seg, in: round(t), line: "", text: "" }, ...s.slice(sel + 1)])
          toast("Split in two")
        }} />
        : <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted"><T>{"No pieces yet. Add one below."}</T></p>}

      {/* timeline: one block per piece, as wide as it is long */}
      <div className="flex items-center justify-between px-1 text-sm">
        <b>{segs.length} piece{segs.length === 1 ? "" : "s"}</b><span className={k === "short" && total > 60 ? "font-semibold text-amber-700" : "text-muted"}>about {Math.round(total)} s{k === "short" && total > 60 ? " (over a minute)" : ""}</span>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-2" role="listbox" aria-label="Pieces">
        {segs.map((s, i) => {
          const len = (s.out - s.in) / (s.speed || 1)
          return (
            <button key={i} type="button" role="option" aria-selected={i === sel} onClick={() => setSel(i)}
              style={{ width: `${Math.max(64, Math.min(220, len * 12))}px` }}
              className={`relative h-16 shrink-0 overflow-hidden rounded-xl border-2 text-left ${i === sel ? "border-brand" : "border-line"}`}>
              <Thumb clip={clipBySrc[s.src]} />
              <span className="absolute inset-x-0 bottom-0 flex justify-between bg-black/55 px-1.5 text-xs font-semibold text-white">
                <span>{i + 1}{s.line ? " 🗣" : ""}{s.text ? " T" : ""}</span><span>{len.toFixed(1)}s</span>
              </span>
            </button>
          )
        })}
        <AddPiece clips={info.clips.map((src) => clipBySrc[src]).filter(Boolean)} onAdd={(c) => {
          const secs = c.seconds ?? 5
          change((s) => [...s, { src: c.src, in: 0, out: round(Math.min(secs, 8)), line: "" }])
          setSel(segs.length)
        }} />
      </div>

      {seg && (
        <section className="flex flex-col gap-3 rounded-2xl border-2 border-line bg-white p-3">
          <div className="flex flex-wrap items-center gap-2">
            <b className="mr-auto">Piece {sel + 1}</b>
            <IconBtn label="Move earlier" disabled={sel === 0} onClick={() => { change((s) => swap(s, sel, sel - 1)); setSel(sel - 1) }}><ArrowLeft className="size-5" /></IconBtn>
            <IconBtn label="Move later" disabled={sel === segs.length - 1} onClick={() => { change((s) => swap(s, sel, sel + 1)); setSel(sel + 1) }}><ArrowRight className="size-5" /></IconBtn>
            <IconBtn label="Copy" onClick={() => { change((s) => [...s.slice(0, sel + 1), { ...seg }, ...s.slice(sel + 1)]); setSel(sel + 1) }}><Copy className="size-5" /></IconBtn>
            <IconBtn label="Remove" onClick={() => { change((s) => s.filter((_, i) => i !== sel)); setSel(Math.max(0, sel - 1)) }}><Trash2 className="size-5 text-red-700" /></IconBtn>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted"><T>{"From"}</T></span><Num value={seg.in} onChange={(v) => setSeg({ in: v })} />
            <span className="text-muted">to</span><Num value={seg.out} onChange={(v) => setSeg({ out: v })} />
            <span className="text-muted">s of {Math.round(clipBySrc[seg.src]?.seconds ?? 0)}</span>
          </div>
          <LineEditor id={id} seg={seg} voice={edit.voice} onChange={(line) => setSeg({ line })} />
          <label className="block">
            <span className="text-sm font-semibold"><T>{"Text on screen"}</T> <span className="font-normal text-muted">(first 4 seconds of the piece)</span></span>
            <input value={seg.text ?? ""} onChange={(e) => setSeg({ text: e.target.value })} lang="ta" placeholder="e.g. நாள் 10"
              className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
          </label>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <Select label="Speed" value={String(seg.speed ?? 1)} onChange={(v) => setSeg({ speed: Number(v) })}
              options={[0.5, 1, 1.5, 2, 3, 4].map((v) => [String(v), v === 1 ? "normal" : `${v}×`])} />
            <Select label="Clip's own sound" value={String(seg.clip_volume ?? (seg.line ? 0.5 : 1))} onChange={(v) => setSeg({ clip_volume: Number(v) })}
              options={[0, 0.25, 0.5, 1].map((v) => [String(v), v === 0 ? "off" : v === 1 ? "full" : `${v * 100}%`])} />
          </div>
        </section>
      )}

      <div className="sticky bottom-[76px] z-10 flex gap-2 rounded-2xl border border-line bg-cream/95 p-2 backdrop-blur lg:bottom-2">
        <button type="button" disabled={!draft || busy} onClick={() => save(false)} className="flex-1 rounded-xl border-2 border-line bg-white py-2.5 font-semibold disabled:opacity-40"><T>{"Save"}</T></button>
        <button type="button" disabled={busy} onClick={() => save(true)} className="flex-[2] rounded-xl bg-brand py-2.5 font-semibold text-white disabled:opacity-40"><T>{"Save and build a draft"}</T></button>
      </div>
    </div>
  )
}

function Player({ seg, clip, k, onIn, onOut, onSplit }: {
  seg: Segment; clip?: ClipInfo; k: Kind; onIn: (t: number) => void; onOut: (t: number) => void; onSplit: (t: number) => void
}) {
  const link = useLink()
  const v = useRef<HTMLVideoElement>(null)
  // the small copy's address, remembered with the clip it belongs to
  const [found, setFound] = useState<{ proxy: string; url: string } | null>(null)
  const url = clip?.proxy && found?.proxy === clip.proxy ? found.url : ""
  const [t, setT] = useState(seg.in)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    const proxy = clip?.proxy
    if (proxy) link.fileUrl(proxy).then((u) => setFound({ proxy, url: u }))
  }, [clip?.proxy, link])
  const [poster, setPoster] = useState<{ thumb: string; url: string } | null>(null)
  useEffect(() => {
    const thumb = clip?.thumb
    if (thumb) link.fileUrl(thumb).then((u) => setPoster({ thumb, url: u }))
  }, [clip?.thumb, link])
  useEffect(() => {
    if (v.current) v.current.currentTime = seg.in
  }, [seg.src, seg.in, url])
  const playPiece = () => {
    const el = v.current
    if (!el) return
    if (playing) { el.pause(); return }
    if (el.currentTime < seg.in || el.currentTime >= seg.out - 0.1) el.currentTime = seg.in
    el.playbackRate = seg.speed || 1
    el.play()
  }
  const nudge = (d: number) => { if (v.current) v.current.currentTime = Math.max(0, v.current.currentTime + d) }
  const portrait = clip?.orientation === "portrait"
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-ink p-2">
      {url ? (
        <video ref={v} src={url} playsInline muted={false} preload="auto" poster={poster?.thumb === clip?.thumb ? poster?.url : undefined}
          onTimeUpdate={(e) => {
            const el = e.currentTarget
            setT(el.currentTime)
            if (!el.paused && el.currentTime >= seg.out) { el.pause(); el.currentTime = seg.in }
          }}
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          className={`mx-auto w-full rounded-xl bg-black object-contain ${portrait || k === "short" ? "max-h-[48vh]" : "aspect-video"}`} />
      ) : (
        <div className="grid aspect-video place-items-center rounded-xl text-center text-sm text-white/70">
          <T>{"The small copy of this clip is not ready yet. The laptop makes it with the next clip check."}</T>
        </div>
      )}
      {/* where the piece sits in the clip, and the play head */}
      <div className="relative h-2 rounded-full bg-white/20">
        {clip?.seconds ? (
          <>
            <span className="absolute h-2 rounded-full bg-white/60" style={{ left: `${(seg.in / clip.seconds) * 100}%`, width: `${((seg.out - seg.in) / clip.seconds) * 100}%` }} />
            <span className="absolute -top-1 h-4 w-1 rounded bg-amber-400" style={{ left: `${(t / clip.seconds) * 100}%` }} />
          </>
        ) : null}
      </div>
      <div className="grid grid-cols-6 gap-1.5 text-xs font-semibold text-white">
        <Ctl label="−1 s" onClick={() => nudge(-1)}><Rewind className="size-5" /></Ctl>
        <Ctl label={playing ? "Pause" : "Play piece"} onClick={playPiece} strong>{playing ? <Pause className="size-5" /> : <Play className="size-5" />}</Ctl>
        <Ctl label="+1 s" onClick={() => nudge(1)}><FastForward className="size-5" /></Ctl>
        <Ctl label="Start here" onClick={() => onIn(round(t))}><span className="text-base leading-none">[</span></Ctl>
        <Ctl label="End here" onClick={() => onOut(round(t))}><span className="text-base leading-none">]</span></Ctl>
        <Ctl label="Split here" onClick={() => onSplit(t)}><Scissors className="size-5" /></Ctl>
      </div>
      <p className="text-center text-xs text-white/70 tabular-nums">at {t.toFixed(1)} s · piece {seg.in.toFixed(1)}–{seg.out.toFixed(1)} s</p>
    </section>
  )
}

function LineEditor({ id, seg, voice, onChange }: { id: string; seg: Segment; voice?: Edit["voice"]; onChange: (line: string) => void }) {
  const link = useLink()
  const toast = useToast()
  const [state, setState] = useState<"" | "asking" | "playing">("")
  const secs = (seg.out - seg.in) / (seg.speed || 1)
  const need = words(seg.line) / WORDS_PER_SECOND
  const hear = async () => {
    const text = (seg.line ?? "").trim()
    if (!text) return
    setState("asking")
    const jobId = await newJob(link, id, "voice", { text, voice: voice?.name ?? "pallavi", rate: voice?.rate ?? "+0%" })
    for (let i = 0; i < 60; i++) { // the laptop answers in a few seconds when it is on
      await new Promise((r) => setTimeout(r, 1500))
      const j = await link.readJson<Job & { voice_file?: string }>(`episodes/${id}/jobs/${jobId}.json`)
      if (j?.state === "done" && j.voice_file) {
        const a = new Audio(await link.fileUrl(j.voice_file))
        setState("playing")
        a.onended = a.onerror = () => setState("")
        a.play().catch(() => setState(""))
        return
      }
      if (j?.state === "failed") break
    }
    setState("")
    toast("The laptop did not answer: is it on?", "problem")
  }
  return (
    <label className="block">
      <span className="text-sm font-semibold"><T>{"Voice-over line"}</T></span>
      <textarea value={seg.line ?? ""} onChange={(e) => onChange(e.target.value)} rows={3} lang="ta"
        placeholder="Tamil voice-over for this piece (empty: the clip's own sound)" className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
      <span className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className={need > secs + 0.5 ? "text-amber-700" : "text-muted"}>
          {seg.line ? `${words(seg.line)} words ≈ ${need.toFixed(1)} s of voice${need > secs + 0.5 ? " (longer than the piece)" : ""}` : ""}
        </span>
        <button type="button" disabled={!seg.line?.trim() || state !== ""} onClick={hear}
          className="flex items-center gap-1 rounded-lg border-2 border-line px-2.5 py-1 text-sm font-semibold disabled:opacity-50">
          <Volume2 className="size-4 text-brand" aria-hidden /> <T>{state === "asking" ? "Voicing…" : state === "playing" ? "Playing" : "Hear it"}</T>
        </button>
      </span>
    </label>
  )
}

function AddPiece({ clips, onAdd }: { clips: ClipInfo[]; onAdd: (c: ClipInfo) => void }) {
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="grid h-16 w-16 shrink-0 place-items-center rounded-xl border-2 border-dashed border-line text-brand" aria-label="Add a piece">
        <Plus className="size-6" />
      </button>
    )
  }
  return (
    <div className="flex shrink-0 gap-1.5">
      {clips.map((c) => (
        <button key={c.src} type="button" onClick={() => { onAdd(c); setOpen(false) }} className="relative h-16 w-20 overflow-hidden rounded-xl border-2 border-brand" aria-label={`Add ${c.name}`}>
          <Thumb clip={c} />
          <span className="absolute inset-x-0 bottom-0 bg-black/55 text-center text-xs font-semibold text-white">+ add</span>
        </button>
      ))}
    </div>
  )
}

function Thumb({ clip }: { clip?: ClipInfo }) {
  const link = useLink()
  const [url, setUrl] = useState("")
  useEffect(() => {
    if (clip?.thumb) link.fileUrl(clip.thumb).then(setUrl)
  }, [clip?.thumb, link])
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="" className="absolute inset-0 size-full object-cover" /> : <span className="absolute inset-0 bg-slate-300" />
}

function Ctl({ label, onClick, children, strong }: { label: string; onClick: () => void; children: React.ReactNode; strong?: boolean }) {
  const { t } = useT()
  label = t(label)
  return (
    <button type="button" onClick={onClick} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl ${strong ? "bg-brand" : "bg-white/10"}`}>
      {children}<span className="leading-tight">{label}</span>
    </button>
  )
}

function IconBtn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  const { t } = useT()
  label = t(label)
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
      className="flex h-10 items-center gap-1 rounded-xl border-2 border-line px-2 text-sm font-semibold disabled:opacity-30">
      {children}<span className="max-sm:sr-only">{label}</span>
    </button>
  )
}

function Num({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return <input type="number" step="0.1" min={0} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-20 rounded-lg border border-line px-2 py-1" />
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[][] }) {
  const { t } = useT()
  label = t(label)
  return (
    <label className="block">
      <span className="font-semibold">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-xl border border-line bg-white px-2 py-2">
        {options.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
      </select>
    </label>
  )
}

const words = (s?: string) => (s ?? "").trim().split(/\s+/).filter(Boolean).length
const round = (n: number) => Math.round(n * 10) / 10
const swap = <X,>(a: X[], i: number, j: number) => { const b = [...a]; [b[i], b[j]] = [b[j], b[i]]; return b }
