"use client"
/* Edit: the voice, and for the long video and the Short the clip pieces in order, each with its trim and its Tamil
 * voice-over line. Only changes edit.json; "Save and rebuild" asks the laptop for a new version. */
import { Clapperboard, Mic, Volume2 } from "lucide-react"
import { T } from "@/lib/i18n"
import Link from "next/link"
import { useState } from "react"
import { Button, Card } from "@/components/ui"
import { useJson, useLink } from "@/lib/app-context"
import { newJob, type Job } from "@/lib/link"
import { VOICES, type Analysis, type Edit, type EpisodeInfo, type Segment, type Suggestion } from "@/lib/types"
import { useTrainedVoices } from "@/lib/voices"

const WORDS_PER_SECOND = 1.5 // Pallavi and Valluvar speak about 1.5–1.6 Tamil words a second

export function EditorCard({ id, info, analyses, jobs, onRebuild }: {
  id: string; info: EpisodeInfo; analyses: Record<string, Analysis>; jobs: Job[]; onRebuild: () => Promise<void>
}) {
  const link = useLink()
  const name = `episodes/${id}/edit.json`
  const [saved, reload] = useJson<Edit>(name)
  const [suggestion] = useJson<Suggestion>(`episodes/${id}/suggestion.json`)
  const trained = useTrainedVoices()
  const [draft, setDraft] = useState<Edit | null>(null) // unsaved changes; without them the saved edit is shown
  const [busy, setBusy] = useState(false)
  const edit = draft ?? saved
  const building = jobs.some((j) => j.type === "build" && (j.state === "queued" || j.state === "running"))

  const change = (fn: (e: Edit) => void) => {
    const copy = structuredClone(edit ?? {}) as Edit
    fn(copy)
    setDraft(copy)
  }
  const save = async () => {
    if (!draft) return
    const latest = (await link.readJson<Edit>(name)) ?? {} // keep what the Details tab saved meanwhile
    await link.writeJson(name, { ...latest, voice: draft.voice, long: draft.long, short: draft.short, request: draft.request, crisp: draft.crisp,
      ...(draft.request !== latest.request ? { lines_from: draft.lines_from, title: draft.title, description: draft.description, tags: draft.tags, claude_review: draft.claude_review, music: draft.music, music_idea: draft.music_idea } : {}) })
    await reload()
    setDraft(null)
  }

  if (!edit) {
    return (
      <Card title="Edit">
        <p className="text-muted">{building ? "The laptop is making the first version. You can change it here once it is ready." : "Nothing to edit yet: build the video first."}</p>
      </Card>
    )
  }
  const newSuggestion = suggestion && edit.request !== suggestion.request

  return (
    <Card title="Change the video" right={draft ? <span className="text-sm font-semibold text-amber-700">not saved</span> : null}>
      <Link href={`/episodes/${id}/editor`} className="mb-4 flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-lg font-bold text-white hover:bg-brand-dark">
        <Clapperboard className="size-6" aria-hidden /> <T>{"Edit lines, trims and text"}</T>
      </Link>
      <Link href={`/episodes/${id}/record`} className="mb-4 flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-red-300 bg-white px-4 font-bold text-red-700">
        <Mic className="size-5" aria-hidden /> <T>{"Record the voice-over in my voice"}</T>
      </Link>
      <p className="-mt-2 mb-3 text-sm text-muted"><T>{"Everything about the pieces is in one place: watch the real clips, trim, split, reorder, change and hear each line, add text on screen. Below: the voice for the whole video."}</T></p>
      {newSuggestion && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-violet-50 p-3 text-sm">
          <T>{"Claude wrote a version with voice-over lines."}</T>
          <Button small kind="secondary" onClick={() => setDraft({ ...edit, long: suggestion.long, short: suggestion.short, request: suggestion.request, lines_from: { by: "claude", mode: suggestion.mode },
            ...(suggestion.title ? { title: suggestion.title } : {}), ...(suggestion.description ? { description: suggestion.description } : {}),
            ...(suggestion.tags ? { tags: suggestion.tags } : {}), ...(suggestion.review ? { claude_review: suggestion.review } : {}),
            ...(suggestion.music?.track && !edit.music?.track ? { music: { track: suggestion.music.track, volume: 0.14 } } : {}),
            ...(suggestion.music?.mood || suggestion.music?.search ? { music_idea: { mood: suggestion.music.mood, search: suggestion.music.search } } : {}) })}>
            <T>{"Use it"}</T>
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-semibold"><T>{"Voice"}</T></span>
          <span className="mt-1 flex gap-2">
            <select value={edit.voice?.name ?? "pallavi"} onChange={(ev) => change((e) => { e.voice = { ...e.voice, name: ev.target.value } })}
              className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-2">
              {VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}: {v.note}</option>)}
            </select>
            <ListenButton voice={edit.voice?.name ?? "pallavi"} />
          </span>
        </label>
        <label className="block">
          <span className="text-sm font-semibold"><T>{"Voice speed"}</T></span>
          <select value={edit.voice?.rate ?? "+0%"} onChange={(ev) => change((e) => { e.voice = { ...e.voice, rate: ev.target.value } })}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2">
            {["-20%", "-10%", "+0%", "+10%"].map((r) => <option key={r} value={r}>{r === "+0%" ? "normal" : r === "-20%" ? "slow" : r === "-10%" ? "a little slower" : "a little faster"}</option>)}
          </select>
        </label>
      </div>

      {trained.length ? (
        <div className="mt-3 flex flex-col gap-2 rounded-xl border-2 border-leaf/40 bg-green-50 p-3">
        <label className="block">
          <span className="text-sm font-semibold"><T>{"Sound like me"}</T></span>
          <select value={edit.voice?.mine ?? ""} onChange={(ev) => change((e) => {
            const v = { ...e.voice }
            if (ev.target.value) v.mine = ev.target.value as "app" | "all"; else delete v.mine
            e.voice = v
          })} className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2">
            <option value=""><T>{"Off: voices as they are"}</T></option>
            <option value="app"><T>{"The app voice lines in my voice"}</T></option>
            <option value="all"><T>{"Everything in my voice (also recordings by others)"}</T></option>
          </select>
        </label>
        {edit.voice?.mine && trained.length > 1 && (
          <label className="block">
            <span className="text-sm font-semibold"><T>{"Whose voice"}</T></span>
            <select value={trained.some((v) => v.id === edit.voice?.who) ? edit.voice?.who : trained[0].id}
              onChange={(ev) => change((e) => { e.voice = { ...e.voice, who: ev.target.value } })}
              className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2">
              {trained.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </label>
        )}
        {edit.voice?.who && !trained.some((v) => v.id === edit.voice?.who) && edit.voice?.mine && (
          <span className="text-xs text-amber-800"><T>{"The voice chosen before was deleted: the first trained voice is used."}</T></span>
        )}
        <span className="text-xs text-muted">{trained.length === 1 ? `${trained[0].name} · ` : ""}<T>{"Uses a trained voice (My voice). Building takes a few minutes longer."}</T></span>
        </div>
      ) : (
        <Link href="/myvoice" className="mt-3 block text-sm font-semibold text-brand"><T>{"Want the voice-over in your own voice? Train My voice →"}</T></Link>
      )}

      <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl bg-cream p-3">
        <input type="checkbox" checked={edit.crisp !== false} onChange={(ev) => change((e) => { e.crisp = ev.target.checked })} className="mt-1 size-6 shrink-0" />
        <span><span className="font-semibold"><T>{"Make it crisp"}</T></span><br />
          <span className="text-sm text-muted"><T>{"Steadies shaky pieces, brightens dark ones, sharpens a little, cleans background noise and lowers the clip's sound while the voice speaks."}</T></span></span>
      </label>

      <details className="mt-4 rounded-xl border border-line p-3">
        <summary className="cursor-pointer text-sm font-semibold"><T>{"Pieces as a list (for a quick fix without the editor)"}</T></summary>
        {(["short", "long"] as const).map((kind) => (edit[kind] || draft) && (
          <Pieces key={kind} kind={kind} segs={edit[kind]?.segments ?? []} clips={info.clips} analyses={analyses}
            onChange={(segs) => change((e) => { if (segs.length) e[kind] = { segments: segs }; else delete e[kind] })} />
        ))}
      </details>

      <div className="mt-5 flex flex-wrap gap-2">
        <Button disabled={busy || building || (!edit.long && !edit.short)} onClick={async () => {
          setBusy(true)
          await save()
          await onRebuild()
          setBusy(false)
        }}>{building ? "Building…" : draft ? "Save and rebuild" : "Rebuild"}</Button>
        {draft && <Button kind="ghost" onClick={() => setDraft(null)}><T>{"Undo changes"}</T></Button>}
        {!draft && !building && <RetrimButton onRetrim={() => newJob(link, id, "build", { fresh: "1" }).then(() => undefined)} />}
      </div>
    </Card>
  )
}

function Pieces({ kind, segs, clips, analyses, onChange }: {
  kind: "long" | "short"; segs: Segment[]; clips: string[]; analyses: Record<string, Analysis>; onChange: (s: Segment[]) => void
}) {
  const set = (i: number, patch: Partial<Segment>) => onChange(segs.map((s, k) => (k === i ? { ...s, ...patch } : s)))
  const move = (i: number, d: number) => {
    const s = [...segs]
    const [x] = s.splice(i, 1)
    s.splice(i + d, 0, x)
    onChange(s)
  }
  const total = segs.reduce((t, s) => t + Math.max((s.out - s.in) / (s.speed || 1), words(s.line) / WORDS_PER_SECOND + 0.65), 0)
  return (
    <div className="mt-6">
      <div className="flex items-baseline justify-between">
        <h3 className="font-bold">{kind === "long" ? "Long video" : "Short"}</h3>
        <span className={`text-sm ${kind === "short" && total > 60 ? "text-amber-700" : "text-muted"}`}>
          about {Math.round(total)} s{kind === "short" && total > 60 ? " (over a minute)" : ""}
        </span>
      </div>
      <ol className="mt-2 space-y-3">
        {segs.map((s, i) => {
          const secs = (s.out - s.in) / (s.speed || 1)
          const need = words(s.line) / WORDS_PER_SECOND
          const max = analyses[s.src]?.seconds
          return (
            <li key={i} className="rounded-xl border border-line bg-slate-50 p-3">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">{i + 1}</span>
                <select value={s.src} onChange={(e) => set(i, { src: e.target.value })} className="min-w-0 flex-1 rounded-lg border border-line bg-white px-2 py-1 text-sm">
                  {clips.map((c) => <option key={c} value={c}>{c.split("/").pop()}</option>)}
                </select>
                <IconButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</IconButton>
                <IconButton label="Move down" disabled={i === segs.length - 1} onClick={() => move(i, 1)}>↓</IconButton>
                <IconButton label="Remove" onClick={() => onChange(segs.filter((_, k) => k !== i))}>✕</IconButton>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted"><T>{"Use from"}</T></span>
                <Num value={s.in} max={max} onChange={(v) => set(i, { in: v })} />
                <span className="text-muted">to</span>
                <Num value={s.out} max={max} onChange={(v) => set(i, { out: v })} />
                <span className="text-muted">seconds ({secs.toFixed(1)} s{max ? ` of ${Math.round(max)}` : ""})</span>
              </div>
              <textarea value={s.line ?? ""} onChange={(e) => set(i, { line: e.target.value })} rows={2} lang="ta"
                placeholder="Tamil voice-over (leave empty to keep the clip's own sound)"
                className="mt-2 w-full rounded-lg border border-line bg-white px-3 py-2" />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className={need > secs + 0.5 ? "text-amber-700" : "text-muted"}>
                  {s.line ? `${words(s.line)} words ≈ ${need.toFixed(1)} s of voice${need > secs + 0.5 ? " (longer than the clip: its last picture is held)" : ""}${/\[.*?\]/.test(s.line) ? " · fill in the [brackets]" : ""}` : ""}
                </span>
                <span className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1 text-muted">speed
                  <select value={String(s.speed ?? 1)} onChange={(e) => set(i, { speed: Number(e.target.value) })}
                    className="rounded-lg border border-line bg-white px-1 py-0.5">
                    {[0.5, 1, 1.5, 2, 3, 4].map((v) => <option key={v} value={v}>{v === 1 ? "normal" : `${v}×`}</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-1 text-muted">clip sound
                  <select value={String(s.clip_volume ?? (s.line ? 0.25 : 1))} onChange={(e) => set(i, { clip_volume: Number(e.target.value) })}
                    className="rounded-lg border border-line bg-white px-1 py-0.5">
                    {[0, 0.25, 0.5, 1].map((v) => <option key={v} value={v}>{v === 0 ? "off" : v === 1 ? "full" : `${v * 100}%`}</option>)}
                  </select>
                </label>
                </span>
              </div>
            </li>
          )
        })}
      </ol>
      <button className="mt-2 text-sm font-semibold text-brand" onClick={() => {
        const src = clips[0]
        const a = analyses[src]
        onChange([...segs, { src, in: a?.best[0] ?? 0, out: a?.best[1] ?? 5, line: "" }])
      }}>+ Add a piece</button>
    </div>
  )
}

function IconButton({ children, onClick, disabled, label }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-sm disabled:opacity-30">{children}</button>
  )
}

function Num({ value, onChange, max }: { value: number; onChange: (v: number) => void; max?: number }) {
  return (
    <input type="number" step="0.5" min={0} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))}
      className="w-20 rounded-lg border border-line bg-white px-2 py-1" />
  )
}

const words = (s?: string) => (s ?? "").trim().split(/\s+/).filter(Boolean).length

/** Plays the chosen voice's sample (the same Tamil sentence for every voice). */
function ListenButton({ voice }: { voice: string }) {
  const link = useLink()
  const [playing, setPlaying] = useState(false)
  return (
    <button type="button" disabled={playing} onClick={async () => {
      setPlaying(true)
      const a = new Audio(await link.fileUrl(`voices/${voice}.mp3`))
      a.onended = a.onerror = () => setPlaying(false)
      a.play().catch(() => setPlaying(false))
    }} className="flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-line bg-white px-3 font-semibold disabled:opacity-60">
      <Volume2 className="size-5 text-brand" aria-hidden /> {playing ? "Playing" : "Listen"}
    </button>
  )
}

/** Throws away the pieces and lets the laptop trim the clips again (titles, voice and descriptions are kept). */
function RetrimButton({ onRetrim }: { onRetrim: () => Promise<void> }) {
  const [asking, setAsking] = useState(false)
  if (!asking) return <Button kind="ghost" onClick={() => setAsking(true)}><T>{"Trim again automatically"}</T></Button>
  return (
    <span className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-2 text-sm">
      <T>{"Your pieces and lines are replaced by a new automatic trim."}</T>
      <Button small onClick={async () => { await onRetrim(); setAsking(false) }}><T>{"Yes, trim again"}</T></Button>
      <Button small kind="ghost" onClick={() => setAsking(false)}><T>{"Cancel"}</T></Button>
    </span>
  )
}
