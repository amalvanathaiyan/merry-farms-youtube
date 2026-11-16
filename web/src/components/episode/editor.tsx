"use client"
/* The edit: title, voice, and for the long video and the Short a list of clip pieces, each with its trim and its
 * Tamil voice-over line. Everything here only changes edit.json; "Build" asks a laptop to make the videos. */
import { useState } from "react"
import { Button, Card, Warn } from "@/components/ui"
import { useJson, useLink } from "@/lib/app-context"
import { plainEdit } from "@/lib/episodes"
import { newJob, type Job } from "@/lib/link"
import { VOICES, type Analysis, type ClipsFile, type Edit, type EpisodeInfo, type Segment, type Suggestion } from "@/lib/types"

const WORDS_PER_SECOND = 1.5 // Pallavi and Valluvar speak about 1.5–1.6 Tamil words a second

export function EditorCard({ id, info, analyses, jobs }: {
  id: string; info: EpisodeInfo; analyses: Record<string, Analysis>; jobs: Job[]
}) {
  const link = useLink()
  const base = `episodes/${id}`
  const [saved, reload] = useJson<Edit>(`${base}/edit.json`)
  const [suggestion] = useJson<Suggestion>(`${base}/suggestion.json`)
  const [clips] = useJson<ClipsFile>("clips.json")
  // `draft` holds unsaved changes; without it the saved edit is shown
  const [draft, setDraft] = useState<Edit | null>(null)
  const [busy, setBusy] = useState(false)
  const edit = draft ?? saved
  const dirty = draft !== null
  const setEdit = (e: Edit) => setDraft(e)

  const change = (fn: (e: Edit) => void) => {
    const copy = structuredClone(edit ?? {}) as Edit
    fn(copy)
    setDraft(copy)
  }
  const save = async () => {
    if (!edit) return
    setBusy(true)
    await link.writeJson(`${base}/edit.json`, edit)
    await reload()
    setDraft(null)
    setBusy(false)
  }
  const building = jobs.some((j) => j.type === "build" && (j.state === "queued" || j.state === "running"))
  const clipInfos = Object.values(clips?.days ?? {}).flat().filter((c) => info.clips.includes(c.src))
  const newerSuggestion = suggestion && (!saved || (saved as Suggestion).request !== suggestion.request)

  if (!edit) {
    return (
      <Card title="Script and edit">
        <p className="mb-3 text-muted">Start with the clips as they are (each clip once, its best part) and write the lines yourself, or ask Claude above for a first draft.</p>
        {suggestion && <div className="mb-3"><Warn>Claude&apos;s suggestion is ready.</Warn></div>}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => { setEdit(plainEdit(clipInfos, analyses, info.name)) }}>Start without AI</Button>
          {suggestion && <Button kind="secondary" onClick={() => { setEdit(stripMeta(suggestion)) }}>Use Claude&apos;s suggestion</Button>}
        </div>
      </Card>
    )
  }

  return (
    <Card title="Script and edit" right={dirty ? <span className="text-sm font-semibold text-amber-700">not saved</span> : null}>
      {newerSuggestion && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-violet-50 p-3 text-sm">
          A new suggestion from Claude is ready.
          <Button small kind="secondary" onClick={() => { setEdit(stripMeta(suggestion!, edit)) }}>Use it</Button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title (Tamil)" value={edit.title?.ta ?? ""} onChange={(v) => change((e) => { e.title = { ...e.title, ta: v } })} />
        <Field label="Title (English)" value={edit.title?.en ?? ""} onChange={(v) => change((e) => { e.title = { ...e.title, en: v } })} />
        <label className="block">
          <span className="text-sm font-semibold">Voice</span>
          <select value={edit.voice?.name ?? "pallavi"} onChange={(ev) => change((e) => { e.voice = { ...e.voice, name: ev.target.value } })}
            className="mt-1 w-full rounded-xl border border-line px-3 py-2">
            {VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}: {v.note}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Voice speed</span>
          <select value={edit.voice?.rate ?? "+0%"} onChange={(ev) => change((e) => { e.voice = { ...e.voice, rate: ev.target.value } })}
            className="mt-1 w-full rounded-xl border border-line px-3 py-2">
            {["-20%", "-10%", "+0%", "+10%"].map((r) => <option key={r} value={r}>{r === "+0%" ? "normal" : r}</option>)}
          </select>
        </label>
      </div>

      {(["long", "short"] as const).map((kind) => (
        <Pieces key={kind} kind={kind} segs={edit[kind]?.segments ?? []} clips={info.clips} analyses={analyses}
          onChange={(segs) => change((e) => { if (segs.length) e[kind] = { segments: segs }; else delete e[kind] })} />
      ))}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button kind="ghost" disabled={!dirty || busy} onClick={save}>Save</Button>
        <Button disabled={busy || building || (!edit.long && !edit.short)} onClick={async () => {
          await save()
          await newJob(link, id, "build")
        }}>{building ? "Building…" : "Save and build videos"}</Button>
      </div>
      <p className="mt-2 text-xs text-muted">A laptop makes both channels&apos; videos; the previews appear below.</p>
    </Card>
  )
}

/** A suggestion as an edit: keeps the voice already chosen and remembers which suggestion it came from. */
function stripMeta(s: Suggestion, keep?: Edit | null): Edit {
  const copy: Partial<Suggestion> = { ...s }
  delete copy.made
  delete copy.mode
  return { voice: keep?.voice ?? { name: "pallavi", rate: "+0%" }, ...copy }
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-xl border border-line px-3 py-2" />
    </label>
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
  const total = segs.reduce((t, s) => t + Math.max(s.out - s.in, words(s.line) / WORDS_PER_SECOND + 0.65), 0)
  return (
    <div className="mt-5">
      <div className="flex items-baseline justify-between">
        <h3 className="font-bold">{kind === "long" ? "Long video (sideways clips)" : "Short (upright clips)"}</h3>
        <span className="text-sm text-muted">about {Math.round(total)} s{kind === "short" && total > 60 ? " — over a minute" : ""}</span>
      </div>
      <ol className="mt-2 space-y-3">
        {segs.map((s, i) => {
          const secs = s.out - s.in
          const need = words(s.line) / WORDS_PER_SECOND
          const max = analyses[s.src]?.seconds
          return (
            <li key={i} className="rounded-xl border border-line p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-brand">{i + 1}</span>
                <select value={s.src} onChange={(e) => set(i, { src: e.target.value })} className="min-w-0 flex-1 rounded-lg border border-line px-2 py-1 text-sm">
                  {clips.map((c) => <option key={c} value={c}>{c.split("/").pop()}</option>)}
                </select>
                <Button small kind="ghost" disabled={i === 0} onClick={() => move(i, -1)}>↑</Button>
                <Button small kind="ghost" disabled={i === segs.length - 1} onClick={() => move(i, 1)}>↓</Button>
                <Button small kind="danger" onClick={() => onChange(segs.filter((_, k) => k !== i))}>Remove</Button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                from <Num value={s.in} max={max} onChange={(v) => set(i, { in: v })} /> to
                <Num value={s.out} max={max} onChange={(v) => set(i, { out: v })} /> s
                <span className="text-muted">({secs.toFixed(1)} s{max ? ` of ${Math.round(max)}` : ""})</span>
                <label className="ml-auto flex items-center gap-1">clip sound
                  <select value={String(s.clip_volume ?? (s.line ? 0.25 : 1))} onChange={(e) => set(i, { clip_volume: Number(e.target.value) })}
                    className="rounded-lg border border-line px-1 py-0.5">
                    {[0, 0.25, 0.5, 1].map((v) => <option key={v} value={v}>{v === 0 ? "off" : v === 1 ? "full" : `${v * 100}%`}</option>)}
                  </select>
                </label>
              </div>
              <textarea value={s.line ?? ""} onChange={(e) => set(i, { line: e.target.value })} rows={2} lang="ta"
                placeholder="Tamil voice-over line (empty: no voice, the clip's own sound)"
                className="mt-2 w-full rounded-lg border border-line px-3 py-2" />
              {s.line && (
                <div className={`text-xs ${need > secs + 0.5 ? "text-amber-700" : "text-muted"}`}>
                  {words(s.line)} words ≈ {need.toFixed(1)} s of voice
                  {need > secs + 0.5 ? " — longer than the clip: its last picture will be held" : ""}
                  {/\[.*?\]/.test(s.line) ? " · fill in the [brackets]" : ""}
                </div>
              )}
            </li>
          )
        })}
      </ol>
      <div className="mt-2">
        <Button small kind="ghost" onClick={() => {
          const src = clips[0]
          const a = analyses[src]
          onChange([...segs, { src, in: a?.best[0] ?? 0, out: a?.best[1] ?? 5, line: "" }])
        }}>+ Add a piece</Button>
      </div>
    </div>
  )
}

function Num({ value, onChange, max }: { value: number; onChange: (v: number) => void; max?: number }) {
  return (
    <input type="number" step="0.5" min={0} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))}
      className="w-20 rounded-lg border border-line px-2 py-1" />
  )
}

const words = (s?: string) => (s ?? "").trim().split(/\s+/).filter(Boolean).length
