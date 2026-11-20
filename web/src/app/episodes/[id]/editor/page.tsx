"use client"
/* The editor: a full screen for one video. Plays the real clips (small copies made by the laptop), trims by watching
 * ("Start here", "End here", "Split here"), a timeline of the pieces, and for the chosen piece its voice-over line
 * (hear it before building), speed, the clip's sound, and text on screen. Saves into edit.json; "Save and build a
 * draft" asks the laptop for a quick version to watch. */
import {
  ArrowLeft, ArrowRight, AudioLines, ChevronLeft, Copy, Mic, Pause, Play, Plus, Rewind, Scissors, FastForward, Square, StepBack,
  StepForward, Trash2, Volume2, Undo2, Redo2,
} from "lucide-react"
import Link from "next/link"
import { TamilText } from "@/components/tamil-text"
import { T, useT } from "@/lib/i18n"
import { useParams } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { useToast } from "@/components/toast"
import { useJson, useLink } from "@/lib/app-context"
import { newJob, type Job } from "@/lib/link"
import { LookEditor } from "@/components/editor/look-editor"
import { SoundEditor } from "@/components/editor/sound-editor"
import { defaultCorner, LogoPanel } from "@/components/editor/logo-panel"
import { useChannels } from "@/lib/channels"
import { TextsEditor } from "@/components/editor/texts-editor"
import { Timeline } from "@/components/editor/timeline"
import { useVoices, WholePlayer } from "@/components/editor/whole-player"
import { layout, pieceAt } from "@/lib/edit-layout"
import { patchMany, removeMany, slowMoAt, splitAt, styleOf, trimTo, withStyle, type Style } from "@/lib/edit-ops"
import { EditBar, type SavedStyle } from "@/components/editor/edit-bar"
import { PRESETS } from "@/components/editor/look-editor"
import type { ClipInfo, ClipsFile, Edit, EpisodeInfo, Mix, Said, Segment } from "@/lib/types"
import { useTrainedVoices } from "@/lib/voices"

type Kind = "long" | "short"
const WORDS_PER_SECOND = 1.5

export default function EditorPage() {
  const { id } = useParams<{ id: string }>()
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const base = `episodes/${id}`
  const [saved, reload, loadingEdit] = useJson<Edit>(`${base}/edit.json`)
  const [info] = useJson<EpisodeInfo>(`${base}/episode.json`)
  const [clips] = useJson<ClipsFile>("clips.json")
  const [draft, setDraft] = useState<Edit | null>(null)
  const edit = draft ?? saved
  // undo and redo: the last 50 versions of the edit while working
  const [past, setPast] = useState<Edit[]>([])
  const [future, setFuture] = useState<Edit[]>([])
  const draftAtStart = useRef(false) // whether the oldest undo step was itself unsaved
  const commit = (next: Edit) => {
    if (!past.length) draftAtStart.current = !!draft
    if (edit) setPast((p) => [...p.slice(-49), edit])
    setFuture([])
    setDraft(next)
  }
  const undo = () => {
    if (!past.length || !edit) return
    setFuture((f) => [edit, ...f])
    setDraft(past.length === 1 && !draftAtStart.current ? null : past[past.length - 1]) // all undone: back to saved
    setPast((p) => p.slice(0, -1))
  }
  const redo = () => {
    if (!future.length || !edit) return
    setPast((p) => [...p, edit])
    setDraft(future[0])
    setFuture((f) => f.slice(1))
  }
  const keys = useRef({ undo, redo })
  useEffect(() => { keys.current = { undo, redo } })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).closest("input, textarea, select")) return
      const k = e.key.toLowerCase()
      if (k === "z" && !e.shiftKey) { e.preventDefault(); keys.current.undo() }
      else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); keys.current.redo() }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
  const [kind, setKind] = useState<Kind | null>(null)
  const k: Kind = kind ?? (edit?.long ? "long" : "short")
  const segs = useMemo(() => edit?.[k]?.segments ?? [], [edit, k])
  const [sel, setSel] = useState(0)
  const seg = segs[Math.min(sel, Math.max(0, segs.length - 1))]
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<"whole" | "piece">("whole")
  const [time, setTime] = useState(0)
  const voices = useVoices(id, edit, segs)
  // the first channel's logo, for the preview when the video carries the channel logo
  const [channelList] = useChannels()
  const logoFolder = (channelList.find((c) => c.id === (info?.channels?.[0] ?? channelList[0]?.id)) ?? channelList[0])?.folder
  const [logoUrl, setLogoUrl] = useState("")
  useEffect(() => {
    if (!logoFolder) return
    let gone = false
    link.fileUrl(`art/${logoFolder}/watermark-150.png`).then((u) => { if (!gone) setLogoUrl(u) }).catch(() => {})
    return () => { gone = true }
  }, [logoFolder, link])
  const lay = useMemo(() => layout(segs, k, voices.seconds, edit ?? undefined), [segs, k, voices.seconds, edit])
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [selecting, setSelecting] = useState(false)
  const [styleClip, setStyleClip] = useState<Style | null>(null)
  const [savedStyles, reloadStyles] = useJson<{ styles: SavedStyle[] }>("styles.json")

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
    commit(copy)
  }
  const setSeg = (patch: Partial<Segment>) => change((s) => s.map((x, i) => (i === sel ? { ...x, ...patch } : x)))

  // editing at the play head and on several pieces (lib/edit-ops.ts)
  const here = () => {
    const i = pieceAt(lay, time)
    return i >= 0 ? { i, local: time - lay.pieces[i].start } : null
  }
  const targets = () => (picked.size ? picked : new Set([sel]))
  const ops = {
    split: () => {
      const h = here()
      const next = h && splitAt(segs, h.i, h.local)
      if (!next) { toast(t("Move the play head inside a piece, away from its ends"), "info"); return }
      change(() => next); setSel(h.i + 1); setPicked(new Set())
    },
    slow: () => {
      const h = here()
      const next = h && slowMoAt(segs, h.i, h.local)
      if (!next) { toast(t("Slow motion works on video pieces"), "info"); return }
      change(() => next); setPicked(new Set()); toast(t("Two seconds around the play head now play at half speed"))
    },
    duplicate: () => { change((s) => [...s.slice(0, sel + 1), structuredClone(s[sel]), ...s.slice(sel + 1)]); setSel(sel + 1) },
    remove: () => {
      const gone = targets()
      change((s) => removeMany(s, gone)); setPicked(new Set()); setSel(Math.max(0, Math.min(...gone) - 1))
    },
    copyStyle: () => { if (seg) { setStyleClip(styleOf(seg)); toast(t("Style copied: choose pieces and paste it")) } },
    pasteStyle: () => { const st = styleClip; if (st) change((s) => patchMany(s, targets(), (x) => withStyle(x, st))) },
    trim: (side: "start" | "end") => {
      const h = here()
      const next = h && trimTo(segs, h.i, h.local, side)
      if (next) change(() => next)
    },
  }
  const saveStyle = async (name: string) => {
    if (!seg) return
    const all = (await link.readJson<{ styles: SavedStyle[] }>("styles.json"))?.styles ?? []
    await link.writeJson("styles.json", { styles: [...all.filter((x) => x.name !== name), { name, style: styleOf(seg) }] })
    await reloadStyles()
    toast(t("Style “{name}” saved for every video", { name }))
  }
  const deleteStyle = async (name: string) => {
    const all = (await link.readJson<{ styles: SavedStyle[] }>("styles.json"))?.styles ?? []
    await link.writeJson("styles.json", { styles: all.filter((x) => x.name !== name) })
    await reloadStyles()
  }
  const bulk = (patch: Record<string, unknown>) => change((s) => patchMany(s, targets(), (x) => {
    if ("look" in patch) {
      const p = PRESETS.find(([id]) => id === patch.look)
      return { ...x, look: !p || p[0] === "none" ? undefined : { ...p[2], preset: p[0] } }
    }
    const out = { ...x, ...patch } as Segment
    for (const key of Object.keys(patch)) if (patch[key] === undefined) delete (out as unknown as Record<string, unknown>)[key]
    return out
  }))
  // keys for the whole-video view (the frame-by-frame player has its own)
  const keyActs = useRef({ ops, seek: (_d: number) => {}, step: (_d: number) => {} }) // eslint-disable-line @typescript-eslint/no-unused-vars
  useEffect(() => {
    keyActs.current = {
      ops,
      seek: (d: number) => setTime((x) => Math.max(0, Math.min(lay.total, x + d))),
      step: (d: number) => { const j = Math.max(0, Math.min(lay.pieces.length - 1, sel + d)); setSel(j); if (lay.pieces[j]) setTime(lay.pieces[j].start + 0.01) },
    }
  })
  useEffect(() => {
    if (mode !== "whole") return
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable]") || e.altKey) return
      const A = keyActs.current
      const ctrl = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      const act = ctrl
        ? (k === "d" ? A.ops.duplicate : e.shiftKey && k === "c" ? A.ops.copyStyle : e.shiftKey && k === "v" ? A.ops.pasteStyle : null)
        : ({ s: A.ops.split, m: A.ops.slow, delete: A.ops.remove, backspace: A.ops.remove, "[": () => A.ops.trim("start"), "]": () => A.ops.trim("end"),
          arrowleft: () => A.seek(e.shiftKey ? -5 : -1), arrowright: () => A.seek(e.shiftKey ? 5 : 1), ",": () => A.seek(-1 / 30), ".": () => A.seek(1 / 30),
          arrowup: () => A.step(-1), arrowdown: () => A.step(1) } as Record<string, () => void>)[k]
      if (act) { e.preventDefault(); act() }
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  }, [mode])

  const save = async (andBuild: boolean) => {
    setBusy(true)
    if (draft) {
      const latest = (await link.readJson<Edit>(`${base}/edit.json`)) ?? {}
      const mine = withHeard(draft, latest) // words the laptop wrote down while this was being edited are kept
      const lineSet = (e: Edit) => [...(e.long?.segments ?? []), ...(e.short?.segments ?? [])].map((s) => (s.line ?? "").trim()).join("|")
      const was = latest.lines_from ?? { by: latest.request ? "claude" as const : "none" as const }
      const lines_from = lineSet(mine) === lineSet(latest) ? latest.lines_from
        : was.by === "none" ? { by: "you" as const } : { ...was, changed: true }
      await link.writeJson(`${base}/edit.json`, { ...latest, long: mine.long, short: mine.short, mix: mine.mix, logo: mine.logo, lines_from })
      await reload()
      setDraft(null)
    }
    if (andBuild) await newJob(link, id, "build")
    setBusy(false)
    toast(andBuild ? "Saved; the laptop is building a draft" : "Saved")
  }

  /** The laptop finished writing down what is said: show it (into the unsaved edit too, if there is one). */
  const heard = async () => {
    const latest = await link.readJson<Edit>(`${base}/edit.json`)
    if (!latest) return
    if (draft) setDraft(withHeard(draft, latest))
    else await reload()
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
  const total = lay.total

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

      {edit.long && !edit.short && (
        <button type="button" disabled={busy || !!draft} onClick={async () => {
          await newJob(link, id, "make_short")
          toast(t("The laptop picks the liveliest moments for a Short and builds a draft"), "info")
        }} className="flex min-h-11 items-center justify-center gap-2 rounded-2xl border-2 border-brand bg-white font-semibold text-brand disabled:opacity-40">
          <Scissors className="size-5" aria-hidden /> <T>{"Make a Short from this video"}</T>
        </button>
      )}
      {draft && edit.long && !edit.short && <p className="-mt-2 text-center text-xs text-muted"><T>{"Save first, then make the Short."}</T></p>}

      <Link href={`/episodes/${id}/record`} className="flex min-h-11 items-center justify-center gap-2 rounded-2xl border-2 border-red-300 bg-white font-semibold text-red-700">
        🎙 <T>{"Record all lines in my voice, one after another"}</T>
      </Link>

      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-white p-1" role="tablist">
        {(["whole", "piece"] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
            className={`rounded-xl py-2 text-sm font-semibold ${mode === m ? "bg-ink text-white" : "text-muted"}`}>
            {t(m === "whole" ? "Whole video" : "This piece (frame by frame)")}
          </button>
        ))}
      </div>

      {mode === "whole" && <WholePlayer id={id} edit={edit} kind={k} lay={lay} clipBySrc={clipBySrc} voices={voices}
        logo={edit.logo?.on && logoUrl ? { url: logoUrl, corner: edit.logo.corner ?? defaultCorner(k) } : undefined}
        time={time} onTime={(tt, piece) => { setTime(tt); if (piece >= 0 && piece !== sel) setSel(piece) }} />}
      {mode === "whole" && segs.length > 0 && <EditBar picked={picked.size} selecting={selecting} canPaste={!!styleClip}
        styles={savedStyles?.styles ?? []} onSelecting={(on) => { setSelecting(on); if (!on) setPicked(new Set()) }} onClear={() => setPicked(new Set())}
        onSplit={ops.split} onSlow={ops.slow} onDuplicate={ops.duplicate} onRemove={ops.remove} onCopyStyle={ops.copyStyle} onPasteStyle={ops.pasteStyle}
        onSaveStyle={saveStyle} onApplyStyle={(st) => change((s) => patchMany(s, targets(), (x) => withStyle(x, st.style)))}
        onDeleteStyle={deleteStyle} onBulk={bulk} />}
      {mode === "piece" && (seg ? <Player seg={seg} clip={clipBySrc[seg.src]} k={k}
        onIn={(t) => setSeg({ in: t })} onOut={(t) => setSeg({ out: t })}
        onSplit={(t) => {
          if (t <= seg.in + 0.5 || t >= seg.out - 0.5) { toast("Move inside the piece to split it", "info"); return }
          change((s) => [...s.slice(0, sel), { ...seg, out: round(t) }, { ...seg, in: round(t), line: "", text: "" }, ...s.slice(sel + 1)])
          toast("Split in two")
        }} />
        : <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted"><T>{"No pieces yet. Add one below."}</T></p>)}

      <div className="flex items-center justify-between px-1 text-sm">
        <b>{segs.length} piece{segs.length === 1 ? "" : "s"}</b><span className={k === "short" && total > 60 ? "font-semibold text-amber-700" : "text-muted"}>about {Math.round(total)} s{k === "short" && total > 60 ? " (over a minute)" : ""}</span>
      </div>
      {segs.length > 0 && <Timeline lay={lay} edit={edit} sel={sel} time={time} clipBySrc={clipBySrc}
        onSel={(i) => { setSel(i); setPicked(new Set()) }} onSeek={setTime} picked={picked} selecting={selecting}
        onPick={(i, range) => setPicked((p) => {
          const n = new Set(p.size ? p : [sel])
          if (range) { const a = Math.min(sel, i), b = Math.max(sel, i); for (let j = a; j <= b; j++) n.add(j) }
          else if (n.has(i)) n.delete(i)
          else n.add(i)
          return n
        })}
        onMove={(from, to) => { change((s) => { const b = [...s]; const [x] = b.splice(from, 1); b.splice(to, 0, x); return b }); setSel(to) }}
        onTrim={(i, patch) => change((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)))} />}
      <div className="flex gap-1.5">
        <AddPiece clips={info.clips.map((src) => clipBySrc[src]).filter(Boolean)} library={clips?.days ?? {}} onAdd={(c) => {
          const secs = c.seconds ?? 5
          change((s) => [...s.slice(0, sel + 1), { src: c.src, in: 0, out: round(c.kind === "photo" ? 4 : Math.min(secs, 8)), line: "" }, ...s.slice(sel + 1)])
          setSel(segs.length ? sel + 1 : 0)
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
          {clipBySrc[seg.src]?.kind !== "photo" && <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted"><T>{"From"}</T></span><Num value={seg.in} onChange={(v) => setSeg({ in: v })} />
            <span className="text-muted">to</span><Num value={seg.out} onChange={(v) => setSeg({ out: v })} />
            <span className="text-muted">s of {Math.round(clipBySrc[seg.src]?.seconds ?? 0)}</span>
          </div>}
          {k === "short" && clipBySrc[seg.src]?.orientation !== "portrait" && (
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className="mr-1 font-semibold"><T>{"Sideways clip"}</T></span>
              {(["fill", "fit"] as const).map((x) => (
                <button key={x} type="button" aria-pressed={(seg.frame ?? "fit") === x} onClick={() => setSeg({ frame: x })}
                  className={`min-h-9 rounded-lg border-2 px-2.5 font-semibold ${(seg.frame ?? "fit") === x ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
                  <T>{x === "fill" ? "Fill the screen (crop the sides)" : "Show all (blurred sides)"}</T>
                </button>
              ))}
              {seg.frame === "fill" && !seg.zoom && (
                <label className="flex min-h-9 w-full cursor-pointer items-center gap-2">
                  <input type="checkbox" className="size-5" checked={seg.follow !== false} onChange={(e) => setSeg({ follow: e.target.checked })} />
                  <span><T>{"Follow the action (the laptop moves the frame to where things happen; the preview shows the middle)"}</T></span>
                </label>
              )}
            </div>
          )}
          {sel > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className="mr-1 font-semibold"><T>{"Starts with"}</T></span>
              {(["cut", "fade", "black", "slide"] as const).map((x) => (
                <button key={x} type="button" aria-pressed={(seg.transition ?? "cut") === x} onClick={() => setSeg({ transition: x })}
                  className={`min-h-9 rounded-lg border-2 px-2.5 font-semibold ${(seg.transition ?? "cut") === x ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
                  <T>{x === "cut" ? "Cut" : x === "fade" ? "Crossfade" : x === "black" ? "Through black" : "Slide"}</T>
                </button>
              ))}
            </div>
          )}
          <LineEditor id={id} seg={seg} voice={edit.voice} onPatch={setSeg} />
          {clipBySrc[seg.src]?.kind !== "photo" && <SaidEditor id={id} seg={seg} unsaved={!!draft} onPatch={setSeg} onHeard={heard} />}
          <TextsEditor seg={seg} pieceLen={lay.pieces[sel]?.len ?? seg.out - seg.in}
            now={lay.pieces[sel] && time >= lay.pieces[sel].start && time < lay.pieces[sel].start + lay.pieces[sel].len ? time - lay.pieces[sel].start : null}
            onPatch={setSeg} onShow={(at) => { if (lay.pieces[sel]) setTime(lay.pieces[sel].start + at) }} />
          <LookEditor seg={seg} kind={k} clip={clipBySrc[seg.src]} onPatch={setSeg}
            onAll={(look) => change((s) => s.map((x) => ({ ...x, look })))}
            onShow={(f) => { const p = lay.pieces[sel]; if (p) setTime(p.start + f * p.shown) }} />
          <SoundEditor seg={seg} piece={lay.pieces[sel]} edit={edit}
            now={lay.pieces[sel] && time >= lay.pieces[sel].start && time < lay.pieces[sel].start + lay.pieces[sel].len ? time - lay.pieces[sel].start : null}
            onPatch={setSeg} onShow={(at) => { if (lay.pieces[sel]) setTime(lay.pieces[sel].start + at) }} />
          {clipBySrc[seg.src]?.kind !== "photo" && <div className="grid grid-cols-2 gap-2 text-sm">
            <Select label="Speed" value={String(seg.speed ?? 1)} onChange={(v) => setSeg({ speed: Number(v) })}
              options={[0.5, 1, 1.5, 2, 3, 4].map((v) => [String(v), v === 1 ? "normal" : `${v}×`])} />
            <Select label="Clip's own sound" value={String(seg.clip_volume ?? (seg.line ? 0.5 : 1))} onChange={(v) => setSeg({ clip_volume: Number(v) })}
              options={[0, 0.25, 0.5, 1].map((v) => [String(v), v === 0 ? "off" : v === 1 ? "full" : `${v * 100}%`])} />
          </div>}
        </section>
      )}

      <MixPanel edit={edit} onChange={(mix) => commit({ ...(structuredClone(edit) as Edit), mix })} />
      <LogoPanel edit={edit} kind={k} onChange={(logo) => commit({ ...(structuredClone(edit) as Edit), logo })} />

      <div className="sticky bottom-[76px] z-10 flex gap-2 rounded-2xl border border-line bg-cream/95 p-2 backdrop-blur lg:bottom-2">
        <button type="button" disabled={!past.length} onClick={undo} aria-label={t("Undo")} title={t("Undo")}
          className="flex w-11 shrink-0 items-center justify-center rounded-xl border-2 border-line bg-white disabled:opacity-30"><Undo2 className="size-5" aria-hidden /></button>
        <button type="button" disabled={!future.length} onClick={redo} aria-label={t("Redo")} title={t("Redo")}
          className="flex w-11 shrink-0 items-center justify-center rounded-xl border-2 border-line bg-white disabled:opacity-30"><Redo2 className="size-5" aria-hidden /></button>
        <button type="button" disabled={!draft || busy} onClick={() => save(false)} className="flex-1 rounded-xl border-2 border-line bg-white py-2.5 font-semibold disabled:opacity-40"><T>{"Save"}</T></button>
        <button type="button" disabled={busy} onClick={() => save(true)} className="flex-[2] rounded-xl bg-brand py-2.5 font-semibold text-white disabled:opacity-40"><T>{"Save and build a draft"}</T></button>
      </div>
    </div>
  )
}

const FPS = 30 // the small copies and the finished videos run at 30 frames a second
const frame = 1 / FPS
/** 75.4 s → "1:15:12" (minutes : seconds : frame) */
const timecode = (t: number) => {
  const f = Math.round(t * FPS)
  const s = Math.floor(f / FPS)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}:${String(f % FPS).padStart(2, "0")}`
}

function Player({ seg, clip, k, onIn, onOut, onSplit }: {
  seg: Segment; clip?: ClipInfo; k: Kind; onIn: (t: number) => void; onOut: (t: number) => void; onSplit: (t: number) => void
}) {
  const link = useLink()
  const { t: tr } = useT()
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
  const playPiece = (muted = false) => {
    const el = v.current
    if (!el) return
    if (playing && !muted) { el.pause(); return }
    el.muted = muted
    if (muted || el.currentTime < seg.in || el.currentTime >= seg.out - 0.1) el.currentTime = seg.in
    el.playbackRate = seg.speed || 1
    el.play()
  }
  const seek = (to: number) => {
    const el = v.current
    if (!el) return
    el.pause()
    el.currentTime = Math.max(0, Math.min(clip?.seconds ?? el.duration ?? to, to))
    setT(el.currentTime)
  }
  const nudge = (d: number) => seek((v.current?.currentTime ?? t) + d)
  // recording a voice plays the piece without sound, from its start
  const latest = useRef({ playPiece, seek, nudge, onIn, onOut, onSplit, t })
  useEffect(() => { latest.current = { playPiece, seek, nudge, onIn, onOut, onSplit, t } })
  useEffect(() => {
    const play = (e: Event) => latest.current.playPiece(!!(e as CustomEvent).detail?.muted)
    const stop = () => { if (v.current) { v.current.pause(); v.current.muted = false } }
    // keys, like other video editors: space play, , and . one frame, ← → one second, I start, O end, S split
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.closest("input, textarea, select, [contenteditable]") || e.ctrlKey || e.metaKey || e.altKey) return
      const L = latest.current
      const acts: Record<string, () => void> = {
        " ": () => L.playPiece(), ",": () => L.nudge(-frame), ".": () => L.nudge(frame),
        ArrowLeft: () => L.nudge(-1), ArrowRight: () => L.nudge(1),
        i: () => L.onIn(round(L.t)), o: () => L.onOut(round(L.t)), s: () => L.onSplit(L.t),
      }
      const act = acts[e.key] ?? acts[e.key.toLowerCase()]
      if (act) { e.preventDefault(); act() }
    }
    window.addEventListener("mf-play-piece", play)
    window.addEventListener("mf-stop-piece", stop)
    window.addEventListener("keydown", key)
    return () => {
      window.removeEventListener("mf-play-piece", play)
      window.removeEventListener("mf-stop-piece", stop)
      window.removeEventListener("keydown", key)
    }
  }, [])
  const portrait = clip?.orientation === "portrait"
  const len = clip?.seconds ?? 0
  if (clip?.kind === "photo") {
    return (
      <section className="flex flex-col gap-2 rounded-2xl bg-ink p-2 text-white">
        {url
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={url} alt={clip.name} className={`mx-auto w-full rounded-xl bg-black object-contain ${portrait || k === "short" ? "max-h-[48vh]" : "aspect-video"}`} />
          : <div className="grid aspect-video place-items-center text-sm text-white/70"><T>{"The picture is not ready yet."}</T></div>}
        <label className="flex flex-wrap items-center justify-center gap-2 text-sm font-semibold">
          <T>{"Photo · show for"}</T>
          <select value={String(seg.out - seg.in)} onChange={(e) => onOut(seg.in + Number(e.target.value))} className="rounded-lg bg-white px-2 py-1 text-ink">
            {[2, 3, 4, 5, 6, 8, 10].map((s) => <option key={s} value={s}>{s} s</option>)}
          </select>
          <span className="font-normal text-white/70"><T>{"with a slow zoom"}</T></span>
        </label>
      </section>
    )
  }
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-ink p-2">
      {url ? (
        <video ref={v} src={url} playsInline preload="auto" poster={poster?.thumb === clip?.thumb ? poster?.url : undefined}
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
      {/* the whole clip: the chosen piece (light), the play head (amber); drag to any frame */}
      {len > 0 && (
        <div className="relative h-7">
          <span className="absolute inset-x-0 top-2.5 h-2 rounded-full bg-white/20" />
          <span className="absolute top-2.5 h-2 rounded-full bg-white/60" style={{ left: `${(seg.in / len) * 100}%`, width: `${((seg.out - seg.in) / len) * 100}%` }} />
          <input type="range" min={0} max={len} step={frame} value={Math.min(t, len)} onChange={(e) => seek(Number(e.target.value))}
            aria-label={tr("Position in the clip")} className="absolute inset-0 w-full cursor-pointer opacity-0" />
          <span className="pointer-events-none absolute top-0.5 h-6 w-1 rounded bg-amber-400" style={{ left: `calc(${(t / len) * 100}% - 2px)` }} />
        </div>
      )}
      <div className="grid grid-cols-4 gap-1.5 text-xs font-semibold text-white sm:grid-cols-8">
        <Ctl label="−1 s" onClick={() => nudge(-1)}><Rewind className="size-5" /></Ctl>
        <Ctl label="−1 frame" onClick={() => nudge(-frame)}><StepBack className="size-5" /></Ctl>
        <Ctl label={playing ? "Pause" : "Play piece"} onClick={() => playPiece()} strong>{playing ? <Pause className="size-5" /> : <Play className="size-5" />}</Ctl>
        <Ctl label="+1 frame" onClick={() => nudge(frame)}><StepForward className="size-5" /></Ctl>
        <Ctl label="+1 s" onClick={() => nudge(1)}><FastForward className="size-5" /></Ctl>
        <Ctl label="Start here" onClick={() => onIn(round(t))}><span className="text-base leading-none">[</span></Ctl>
        <Ctl label="End here" onClick={() => onOut(round(t))}><span className="text-base leading-none">]</span></Ctl>
        <Ctl label="Split here" onClick={() => onSplit(t)}><Scissors className="size-5" /></Ctl>
      </div>
      <p className="text-center text-xs text-white/80 tabular-nums">
        {timecode(t)} · {tr("piece")} {timecode(seg.in)}–{timecode(seg.out)}
        <span className="hidden lg:inline"> · {tr("keys: space play, , . one frame, ← → one second, I start, O end, S split")}</span>
      </p>
    </section>
  )
}

function LineEditor({ id, seg, voice, onPatch }: { id: string; seg: Segment; voice?: Edit["voice"]; onPatch: (p: Partial<Segment>) => void }) {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const [state, setState] = useState<"" | "asking" | "playing">("")
  const [mineState, setMineState] = useState<"" | "asking" | "playing">("")
  const trained = useTrainedVoices()
  const who = trained.find((v) => v.id === voice?.who) ?? trained[0]
  const secs = (seg.out - seg.in) / (seg.speed || 1)
  const need = words(seg.line) / WORDS_PER_SECOND
  const using = seg.voice_src ?? (seg.rec ? "recorded" : seg.line?.trim() ? "app" : "none")
  /** Ask the laptop to voice it (the app voice, or mine: the trained voice, about half a minute) and play it. */
  const ask = async (params: Record<string, string>, set: (s: "" | "asking" | "playing") => void, tries: number) => {
    set("asking")
    const jobId = await newJob(link, id, "voice", { voice: voice?.name ?? "pallavi", rate: voice?.rate ?? "+0%", ...params })
    for (let i = 0; i < tries; i++) { // the laptop answers in a few seconds when it is on
      await new Promise((r) => setTimeout(r, 1500))
      const j = await link.readJson<Job & { voice_file?: string }>(`episodes/${id}/jobs/${jobId}.json`)
      if (j?.state === "done" && j.voice_file) {
        const a = new Audio(await link.fileUrl(j.voice_file))
        set("playing")
        a.onended = a.onerror = () => set("")
        a.play().catch(() => set(""))
        return
      }
      if (j?.state === "failed") { set(""); toast(j.message ?? t("It did not work"), "problem"); return }
    }
    set("")
    toast(t("The laptop did not answer: is it on?"), "problem")
  }
  const hear = () => { const text = (seg.line ?? "").trim(); if (text) ask({ text }, setState, 60) }
  const recInMine = using === "recorded" && !!seg.rec
  const hearMine = () => ask({ mine: "1", who: who?.id ?? "", ...(recInMine ? { rec: seg.rec! } : { text: (seg.line ?? "").trim() }) }, setMineState, 120)
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-cream p-2">
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <span className="mr-1 font-semibold"><T>{"Voice for this piece"}</T></span>
        {(["app", "recorded", "none"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={using === v} disabled={v === "recorded" && !seg.rec}
            onClick={() => onPatch({ voice_src: v })}
            className={`min-h-9 rounded-lg border-2 px-2.5 font-semibold disabled:opacity-40 ${using === v ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
            {t(v === "app" ? "App voice" : v === "recorded" ? "My recording" : "No voice")}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="text-sm font-semibold"><T>{"Voice-over line"}</T> <span className="font-normal text-muted"><T>{"(also the subtitles)"}</T></span></span>
      </label>
      <TamilText value={seg.line ?? ""} onChange={(line) => onPatch({ line })} rows={3} className="-mt-1"
        placeholder={t("Tamil voice-over for this piece (empty: the clip's own sound)")} />
      <span className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className={need > secs + 0.5 ? "text-amber-700" : "text-muted"}>
          {seg.line ? `${words(seg.line)} ${t("words")} ≈ ${need.toFixed(1)} s${need > secs + 0.5 ? ` (${t("longer than the piece")})` : ""}` : ""}
        </span>
        <button type="button" disabled={!seg.line?.trim() || state !== ""} onClick={hear}
          className="flex items-center gap-1 rounded-lg border-2 border-line bg-white px-2.5 py-1 text-sm font-semibold disabled:opacity-50">
          <Volume2 className="size-4 text-brand" aria-hidden /> <T>{state === "asking" ? "Voicing…" : state === "playing" ? "Playing" : "Hear it"}</T>
        </button>
      </span>
      {who && (recInMine || seg.line?.trim()) && (
        <span className="flex flex-wrap items-center justify-end gap-2 text-xs">
          {mineState === "asking" && <span className="text-muted"><T>{"About half a minute the first time…"}</T></span>}
          {voice?.mine ? null : <span className="text-muted"><T>{"(builds use it when Sound like me is on)"}</T></span>}
          <button type="button" disabled={mineState !== ""} onClick={hearMine}
            className="flex items-center gap-1 rounded-lg border-2 border-leaf/50 bg-green-50 px-2.5 py-1 text-sm font-semibold text-green-900 disabled:opacity-50">
            <AudioLines className="size-4" aria-hidden /> <T>{mineState === "asking" ? "Voicing…" : mineState === "playing" ? "Playing" : recInMine ? "The recording in my voice" : "In my voice"}</T>{trained.length > 1 ? ` (${who.name})` : ""}
          </button>
        </span>
      )}
      {seg.line?.trim() && (
        <label className="block">
          <span className="text-sm font-semibold"><T>{"In English"}</T> <span className="font-normal text-muted"><T>{"(YouTube's English captions; the laptop fills it in)"}</T></span></span>
          <input value={seg.line_en_from === seg.line.trim() ? (seg.line_en ?? "") : ""} lang="en"
            onChange={(e) => onPatch({ line_en: e.target.value, line_en_from: (seg.line ?? "").trim() })}
            placeholder={t("Written by the laptop at the next build, or type it")} className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2" />
        </label>
      )}
      <Recorder id={id} seg={seg} secs={secs} onSaved={(rec) => onPatch({ rec, voice_src: "recorded" })}
        onRemove={() => onPatch({ rec: undefined, voice_src: undefined })} onText={(line) => onPatch({ line })} />
    </div>
  )
}

/** The caption fields of `latest` (the edit in the link) put into `mine` wherever a piece of mine has not been
 * listened to yet and the same piece (clip, start, end) was, so saving never throws away what the laptop heard. */
function withHeard(mine: Edit, latest: Edit): Edit {
  const out = structuredClone(mine) as Edit
  for (const k of ["long", "short"] as Kind[]) {
    const theirs = latest[k]?.segments ?? []
    for (const seg of out[k]?.segments ?? []) {
      const got = theirs.find((x) => x.src === seg.src && x.in === seg.in && x.out === seg.out)
      if (!got) continue
      if (!seg.said_range && got.said_range) { seg.said = got.said; seg.said_range = got.said_range }
      const line = (seg.line ?? "").trim()
      if (seg.line_en_from !== line && got.line_en_from === line) { seg.line_en = got.line_en; seg.line_en_from = got.line_en_from }
    }
  }
  return out
}

/** What people say in the clip, as the laptop wrote it down (Tamil, and English): correct a word, or remove a line
 * it misheard (birdsong is sometimes taken for words). These become the subtitles and YouTube's captions. */
function SaidEditor({ id, seg, unsaved, onPatch, onHeard }: {
  id: string; seg: Segment; unsaved: boolean; onPatch: (p: Partial<Segment>) => void; onHeard: () => void
}) {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const [asking, setAsking] = useState(false)
  const range = seg.said_range
  const listened = !!range && range[0] <= seg.in + 0.05 && range[1] >= seg.out - 0.05
  const shown = (seg.said ?? []).map((x, i) => [x, i] as const).filter(([x]) => x.e > seg.in && x.s < seg.out)
  const at = (s: number) => Math.max(0, (s - seg.in) / (seg.speed || 1))
  const edit = (i: number, p: Partial<Said>) => onPatch({ said: (seg.said ?? []).map((x, j) => (j === i ? { ...x, ...p } : x)) })
  const ask = async () => {
    setAsking(true)
    const jobId = await newJob(link, id, "captions")
    for (let n = 0; n < 400; n++) { // up to 20 minutes: listening takes about 10 s per second of speech
      await new Promise((r) => setTimeout(r, 3000))
      const j = await link.readJson<Job>(`episodes/${id}/jobs/${jobId}.json`)
      if (j?.state === "done") { setAsking(false); onHeard(); toast(j.message ?? t("Done")); return }
      if (j?.state === "failed") break
    }
    setAsking(false)
    toast(t("The laptop did not finish: is it on?"), "problem")
  }
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-cream p-2">
      <span className="text-sm font-semibold"><T>{"Words said in this clip"}</T> <span className="font-normal text-muted"><T>{"(subtitles and captions)"}</T></span></span>
      {!listened && (
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted"><T>{"Not listened to yet. The laptop does it by itself after the next draft, or now:"}</T></span>
          <button type="button" disabled={asking || unsaved} onClick={ask}
            className="flex min-h-10 items-center justify-center gap-2 rounded-xl border-2 border-line bg-white px-3 font-semibold disabled:opacity-40">
            <Mic className="size-4 text-brand" aria-hidden /> <T>{asking ? "Listening… (about 10 s for every second of speech)" : "Write down what is said now"}</T></button>
          {unsaved && <span className="text-xs text-muted"><T>{"Save first."}</T></span>}
        </div>
      )}
      {listened && !shown.length && <span className="text-sm text-muted"><T>{"No speech heard in this piece."}</T></span>}
      {shown.map(([x, i]) => (
        <div key={i} className="flex flex-col gap-1 rounded-lg border border-line bg-white p-2">
          <div className="flex items-center justify-between text-xs text-muted">
            <span>{at(x.s).toFixed(1)}–{at(x.e).toFixed(1)} s</span>
            <button type="button" onClick={() => onPatch({ said: (seg.said ?? []).filter((_, j) => j !== i) })}
              aria-label={t("Remove")} title={t("Remove")} className="rounded p-1"><Trash2 className="size-4 text-red-700" aria-hidden /></button>
          </div>
          <textarea rows={2} lang="ta" value={x.ta} onChange={(e) => edit(i, { ta: e.target.value })}
            className="w-full rounded-lg border border-line px-2 py-1" />
          {x.en !== undefined && <input lang="en" value={x.en} onChange={(e) => edit(i, { en: e.target.value })}
            className="w-full rounded-lg border border-line px-2 py-1 text-sm" />}
        </div>
      ))}
    </div>
  )
}

/** Record a voice-over on this phone or laptop while the piece plays (muted) in the player, so the words land on the
 * right pictures. The take is sent to the link (episodes/<id>/rec/…) and used instead of the app voice. */
function Recorder({ id, seg, secs, onSaved, onRemove, onText }: {
  id: string; seg: Segment; secs: number; onSaved: (rec: string) => void; onRemove: () => void; onText: (line: string) => void
}) {
  const link = useLink()
  const toast = useToast()
  const { t } = useT()
  const rec = useRef<MediaRecorder | null>(null)
  const [state, setState] = useState<"" | "count" | "rec" | "saving">("")
  const [left, setLeft] = useState(0)
  const [took, setTook] = useState(0)
  const [writing, setWriting] = useState(false)
  const started = useRef(0)

  /** The laptop writes down what was said (speech model on the laptop, no AI); the text goes into the line box. */
  const writeDown = async (rec: string, quiet = false) => {
    setWriting(true)
    const jobId = await newJob(link, id, "transcribe", { rec })
    for (let i = 0; i < 80; i++) {
      await new Promise((r) => setTimeout(r, 2000))
      const j = await link.readJson<Job & { text?: string }>(`episodes/${id}/jobs/${jobId}.json`)
      if (j?.state === "done") {
        setWriting(false)
        if (j.text) { onText(j.text); toast(t("Your words are in the line box: check and correct them"), "info") }
        else if (!quiet) toast(t("No words were heard in the recording"), "info")
        return
      }
      if (j?.state === "failed") break
    }
    setWriting(false)
    if (!quiet) toast(t("The laptop did not answer: is it on?"), "problem")
  }

  const start = async () => {
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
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
      window.dispatchEvent(new CustomEvent("mf-stop-piece"))
      setState("saving")
      const blob = new Blob(parts, { type: r.mimeType || type || "audio/webm" })
      const ext = blob.type.includes("mp4") ? "m4a" : "webm"
      const name = `rec/${new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14)}.${ext}`
      try {
        await link.writeFile(`episodes/${id}/${name}`, blob)
        setTook((Date.now() - started.current) / 1000)
        onSaved(name)
        toast(t("Recording kept: save, then build a draft to hear it in the video"))
        if (!seg.line?.trim()) writeDown(name, true) // fill the subtitles from what was said
      } catch (e) {
        toast((e as Error).message, "problem")
      }
      setState("")
    }
    rec.current = r
    setState("count") // 3, 2, 1, then the piece plays and the recording starts together
    for (let n = 3; n > 0; n--) {
      setLeft(n)
      await new Promise((ok) => setTimeout(ok, 700))
    }
    window.dispatchEvent(new CustomEvent("mf-play-piece", { detail: { muted: true } }))
    r.start()
    started.current = Date.now()
    setState("rec")
  }
  const stop = () => { if (rec.current?.state === "recording") rec.current.stop() }
  const listen = async () => {
    if (!seg.rec) return
    const a = new Audio(await link.fileUrl(`episodes/${id}/${seg.rec}`))
    a.play().catch(() => toast(t("This recording could not be played here."), "problem"))
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2 text-sm">
      {state === "rec" ? (
        <button type="button" onClick={stop} className="flex min-h-10 items-center gap-1.5 rounded-lg bg-red-700 px-3 font-semibold text-white">
          <Square className="size-4" aria-hidden /> <T>{"Stop recording"}</T>
        </button>
      ) : (
        <button type="button" onClick={start} disabled={state !== ""}
          className="flex min-h-10 items-center gap-1.5 rounded-lg border-2 border-red-300 bg-white px-3 font-semibold text-red-700 disabled:opacity-50">
          <Mic className="size-4" aria-hidden />
          {state === "count" ? `${left}…` : state === "saving" ? t("Sending…") : seg.rec ? t("Record again") : t("Record my voice")}
        </button>
      )}
      {state === "rec" && <span className="animate-pulse font-semibold text-red-700">● <T>{"Recording; the piece plays without sound"}</T></span>}
      {seg.rec && state === "" && (
        <>
          <button type="button" onClick={listen} className="flex min-h-10 items-center gap-1 rounded-lg border-2 border-line bg-white px-3 font-semibold">
            <Play className="size-4" aria-hidden /> <T>{"Listen"}</T></button>
          <button type="button" onClick={onRemove} aria-label={t("Remove the recording")}
            className="flex min-h-10 items-center rounded-lg border-2 border-line bg-white px-2.5 text-red-700">
            <Trash2 className="size-4" aria-hidden /></button>
          <button type="button" disabled={writing} onClick={() => seg.rec && writeDown(seg.rec)}
            className="flex min-h-10 items-center gap-1 rounded-lg border-2 border-line bg-white px-3 font-semibold disabled:opacity-60">
            {writing ? t("Writing down…") : t("Write down what I said")}</button>
          {took > secs + 0.5 && <span className="text-xs text-amber-700"><T>{"Longer than the piece: the last picture is held."}</T></span>}
        </>
      )}
    </div>
  )
}

function AddPiece({ clips, library, onAdd }: { clips: ClipInfo[]; library: Record<string, ClipInfo[]>; onAdd: (c: ClipInfo) => void }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const [day, setDay] = useState("")
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="grid h-16 w-16 shrink-0 place-items-center rounded-xl border-2 border-dashed border-line text-brand" aria-label={t("Add a piece")}>
        <Plus className="size-6" />
      </button>
    )
  }
  const days = Object.keys(library).sort().reverse()
  const shown = day ? library[day] ?? [] : clips
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <select value={day} onChange={(e) => setDay(e.target.value)} aria-label={t("From which day")}
        className="h-16 max-w-32 rounded-xl border-2 border-brand bg-white px-1 text-xs font-semibold">
        <option value="">{t("This video's clips")}</option>
        {days.map((d) => <option key={d} value={d}>{`${d.slice(6, 8)}-${d.slice(4, 6)}-${d.slice(0, 4)}`}</option>)}
      </select>
      {shown.map((c) => (
        <button key={c.src} type="button" onClick={() => { onAdd(c); setOpen(false); setDay("") }} className="relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 border-brand" aria-label={`${t("Add")} ${c.name}`}>
          <Thumb clip={c} />
          <span className="absolute inset-x-0 bottom-0 bg-black/55 text-center text-xs font-semibold text-white">{c.kind === "photo" ? "📷 " : ""}+ {t("add")}</span>
        </button>
      ))}
      <button type="button" onClick={() => setOpen(false)} className="h-16 shrink-0 rounded-xl border-2 border-line px-2 text-sm font-semibold"><T>{"Cancel"}</T></button>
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
  return <input type="number" step="any" min={0} value={Number(value.toFixed(3))} onChange={(e) => onChange(Number(e.target.value))} className="w-20 rounded-lg border border-line px-2 py-1" />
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
const round = (n: number) => Math.round(n * 30) / 30 // to the nearest frame
const swap = <X,>(a: X[], i: number, j: number) => { const b = [...a]; [b[i], b[j]] = [b[j], b[i]]; return b }

/** Every sound track under the pictures, piece by piece, like a video editor's timeline: what plays where.
 * Original sound (shade = how loud), voice (app voice, my recording, or none), music (dips under a voice). */
/** How loud each track is in the whole video (0–200%). */
function MixPanel({ edit, onChange }: { edit: Edit; onChange: (m: Mix) => void }) {
  const { t } = useT()
  const mix = edit.mix ?? {}
  const rows: { key: keyof Mix; name: string; color: string }[] = [
    { key: "original", name: t("Original sound"), color: "accent-emerald-600" },
    { key: "voice", name: t("App voice"), color: "accent-sky-600" },
    { key: "recorded", name: t("My recording"), color: "accent-red-600" },
    { key: "music", name: t("Music"), color: "accent-violet-600" },
  ]
  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-3">
      <div className="flex items-center justify-between">
        <b><T>{"Sound mix (whole video)"}</T></b>
        <button type="button" onClick={() => onChange({})} className="text-sm font-semibold text-brand"><T>{"Reset"}</T></button>
      </div>
      {rows.map((r) => (
        <label key={r.key} className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-2 text-sm">
          <span className="font-semibold">{r.name}</span>
          <input type="range" min={0} max={2} step={0.05} value={mix[r.key] ?? 1} className={r.color}
            onChange={(e) => onChange({ ...mix, [r.key]: Number(e.target.value) })} />
          <span className="text-right tabular-nums">{Math.round((mix[r.key] ?? 1) * 100)}%</span>
        </label>
      ))}
      <p className="text-xs text-muted">
        <T>{"100% is the app's own balance. Music always dips while a voice speaks; each piece's own sound level is set in the piece."}</T>
        {!edit.music?.track && <> <T>{"No music chosen yet: Details → Background music."}</T></>}
      </p>
    </section>
  )
}
