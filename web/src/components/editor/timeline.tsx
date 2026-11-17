"use client"
/* The timeline: the whole video, to scale, with a play head. Tracks: pictures (each piece, its held last frame
 * striped), voice (app voice / recording; dashed while its length is only estimated), text (text on screen and
 * subtitles) and music. Tap a piece to choose it; tap anywhere on the ruler to move the play head; drag a piece to
 * a new place (press and hold on a phone); drag the chosen piece's edges to trim it. Zoom with − and +. */
import { ZoomIn, ZoomOut, Maximize2 } from "lucide-react"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useLink } from "@/lib/app-context"
import type { Layout } from "@/lib/edit-layout"
import { useT } from "@/lib/i18n"
import type { ClipInfo, Edit, Segment } from "@/lib/types"

const ROW = 30
const HANDLE = 16

function useThumbs(names: string[]) {
  const link = useLink()
  const [urls, setUrls] = useState<Record<string, string>>({})
  const key = names.join("|")
  useEffect(() => {
    let gone = false
    Promise.all(names.map(async (n) => [n, await link.fileUrl(n).catch(() => "")] as const)).then((p) => { if (!gone) setUrls(Object.fromEntries(p)) })
    return () => { gone = true }
  }, [key, link]) // eslint-disable-line react-hooks/exhaustive-deps
  return urls
}

type Drag =
  | { kind: "move"; from: number; x0: number; x: number; at: number; started: boolean; pointer: number }
  | { kind: "trim"; i: number; side: "in" | "out"; x0: number; x: number; pointer: number }

export function Timeline({ lay, edit, sel, time, clipBySrc, picked, selecting, onSel, onPick, onSeek, onMove, onTrim }: {
  lay: Layout; edit: Edit; sel: number; time: number; clipBySrc: Record<string, ClipInfo>
  picked: Set<number>; selecting: boolean
  onSel: (i: number) => void; onPick: (i: number, range: boolean) => void; onSeek: (t: number) => void; onMove: (from: number, to: number) => void
  onTrim: (i: number, patch: Partial<Segment>) => void
}) {
  const { t } = useT()
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(320)
  const [zoom, setZoom] = useState<number | null>(null) // pixels per second; null = fit the width
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const total = Math.max(1, lay.total)
  const fitPps = Math.max(2, (width - 24) / total)
  const pps = zoom ?? fitPps
  const thumbs = useThumbs([...new Set(lay.pieces.map((p) => clipBySrc[p.seg.src]?.thumb).filter(Boolean) as string[])])
  const [drag, setDrag] = useState<Drag | null>(null)
  const hold = useRef<number | null>(null)

  // keep the play head in view while playing
  useEffect(() => {
    const el = box.current
    if (!el || drag) return
    const x = time * pps
    if (x < el.scrollLeft + 20 || x > el.scrollLeft + el.clientWidth - 40) el.scrollLeft = Math.max(0, x - el.clientWidth / 3)
  }, [time, pps, drag])

  const step = (m: number) => setZoom(Math.max(2, Math.min(240, pps * m)))
  const xToT = (clientX: number) => {
    const el = box.current!
    return Math.max(0, Math.min(lay.total, (clientX - el.getBoundingClientRect().left + el.scrollLeft - 12) / pps))
  }

  const down = useCallback((e: React.PointerEvent, d: Drag) => {
    e.stopPropagation()
    if (d.kind === "trim" || e.pointerType === "mouse") {
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      setDrag(d)
      return
    }
    // touch: a press-and-hold starts moving a piece; a quick swipe still scrolls the timeline
    const target = e.currentTarget as HTMLElement
    const id = e.pointerId
    hold.current = window.setTimeout(() => {
      try { target.setPointerCapture(id) } catch {}
      setDrag({ ...d, started: true } as Drag)
      navigator.vibrate?.(15)
    }, 350)
  }, [])
  const onTrimDown = useCallback((e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLElement
    down(e, { kind: "trim", i: Number(el.dataset.i), side: el.dataset.side === "in" ? "in" : "out", x0: e.clientX, x: e.clientX, pointer: e.pointerId })
  }, [down])
  const cancelHold = useCallback(() => { if (hold.current) { clearTimeout(hold.current); hold.current = null } }, [])
  const move = (e: React.PointerEvent) => {
    if (!drag) { cancelHold(); return }
    e.preventDefault()
    const started = drag.kind === "move" ? drag.started || Math.abs(e.clientX - drag.x0) > 6 : true
    setDrag({ ...drag, x: e.clientX, ...(drag.kind === "move" ? { started, at: xToT(e.clientX) } : {}) } as Drag)
  }
  const up = (e: React.PointerEvent) => {
    cancelHold()
    const d = drag
    setDrag(null)
    if (!d) return
    if (d.kind === "move") {
      if (!d.started) {
        if (selecting || e.ctrlKey || e.metaKey || e.shiftKey) { onPick(d.from, e.shiftKey); return }
        onSel(d.from); onSeek(lay.pieces[d.from].start + 0.01); return
      }
      const at = xToT(e.clientX)
      let to = lay.pieces.findIndex((p) => at < p.start + p.len / 2)
      if (to < 0) to = lay.pieces.length
      if (to > d.from) to -= 1
      if (to !== d.from) onMove(d.from, to)
      return
    }
    const p = trimmed(d)
    if (p) onTrim(d.i, p)
  }
  /** The new in/out while dragging an edge, kept inside the clip and at least 0.3 s long. */
  const trimmed = (d: Extract<Drag, { kind: "trim" }>): Partial<Segment> | null => {
    const p = lay.pieces[d.i]
    const speed = p.photo ? 1 : p.seg.speed || 1
    const ds = ((d.x - d.x0) / pps) * speed
    const r = (n: number) => Math.round(n * 30) / 30
    if (d.side === "in") {
      if (p.photo) return null
      return { in: r(Math.max(0, Math.min(p.seg.out - 0.3, p.seg.in + ds))) }
    }
    const most = p.photo ? 30 : clipBySrc[p.seg.src]?.seconds ?? p.seg.out
    return { out: r(Math.max(p.seg.in + 0.3, Math.min(most, p.seg.out + ds))) }
  }
  // what is drawn: the chosen piece's edges follow a trim drag
  const live = drag?.kind === "trim" ? { i: drag.i, patch: trimmed(drag) } : null
  const geom = lay.pieces.map((p) => {
    if (!live || live.i !== p.i || !live.patch) return { left: p.start * pps, w: p.len * pps, shown: p.shown * pps }
    const s = { ...p.seg, ...live.patch }
    const speed = p.photo ? 1 : s.speed || 1
    const shown = (s.out - s.in) / speed
    const left = live.patch.in !== undefined ? (p.start + p.shown - shown) * pps : p.start * pps
    return { left, w: Math.max(shown, p.len - p.shown + shown) * pps, shown: shown * pps }
  })
  const inner = total * pps + 36
  const tick = pps >= 40 ? 1 : pps >= 12 ? 5 : pps >= 5 ? 10 : 30
  const dropAt = drag?.kind === "move" && drag.started ? (() => {
    const at = drag.at
    const to = lay.pieces.findIndex((p) => at < p.start + p.len / 2)
    return (to < 0 ? lay.total : lay.pieces[to].start) * pps
  })() : null

  return (
    <section className="flex flex-col gap-1 rounded-2xl border-2 border-line bg-white p-2" aria-label={t("Timeline")}>
      <div className="flex items-center gap-1 text-sm">
        <b className="mr-auto">{t("Timeline")}</b>
        <button type="button" onClick={() => step(1 / 1.6)} aria-label={t("Zoom out")} className="grid size-9 place-items-center rounded-lg border border-line"><ZoomOut className="size-4" aria-hidden /></button>
        <button type="button" onClick={() => setZoom(null)} aria-label={t("Whole video")} className="grid size-9 place-items-center rounded-lg border border-line"><Maximize2 className="size-4" aria-hidden /></button>
        <button type="button" onClick={() => step(1.6)} aria-label={t("Zoom in")} className="grid size-9 place-items-center rounded-lg border border-line"><ZoomIn className="size-4" aria-hidden /></button>
      </div>
      <div className="flex gap-1">
        <div className="flex shrink-0 flex-col pt-5 text-[11px] font-semibold text-muted">
          {[t("Pictures"), t("Voice"), t("Text"), t("Music")].map((n, i) => <span key={n} className="flex items-center" style={{ height: i === 0 ? ROW + 12 : ROW }}>{n}</span>)}
        </div>
        <div ref={box} className="relative min-w-0 flex-1 overflow-x-auto overscroll-x-contain" onPointerMove={move} onPointerUp={up} onPointerCancel={() => { cancelHold(); setDrag(null) }}>
          <div className="relative" style={{ width: inner, height: 20 + ROW + 12 + ROW * 3 }}>
            {/* ruler */}
            <div className="absolute inset-x-0 top-0 h-5 cursor-pointer border-b border-line" onPointerDown={(e) => onSeek(xToT(e.clientX))}>
              {Array.from({ length: Math.floor(total / tick) + 1 }, (_, k) => (
                <span key={k} className="absolute top-0 h-5 border-l border-line pl-0.5 text-[10px] text-muted" style={{ left: 12 + k * tick * pps }}>
                  {k * tick >= 60 ? `${Math.floor((k * tick) / 60)}:${String((k * tick) % 60).padStart(2, "0")}` : `${k * tick}s`}
                </span>
              ))}
            </div>
            {/* pictures */}
            {lay.pieces.map((p, i) => {
              const g = geom[i]
              const thumb = thumbs[clipBySrc[p.seg.src]?.thumb ?? ""]
              const moving = drag?.kind === "move" && drag.started && drag.from === i
              return (
                <div key={i} role="button" tabIndex={0} aria-label={`${t("piece")} ${i + 1}`} aria-pressed={i === sel}
                  onKeyDown={(e) => { if (e.key === "Enter") onSel(i) }}
                  onPointerDown={(e) => down(e, { kind: "move", from: i, x0: e.clientX, x: e.clientX, at: p.start, started: false, pointer: e.pointerId })}
                  className={`absolute overflow-hidden rounded-md border-2 bg-slate-500 bg-cover bg-center select-none [touch-action:pan-x] ${i === sel ? "z-10 border-amber-400" : "border-white"} ${picked.has(i) ? "ring-3 ring-sky-500 ring-offset-1" : ""} ${moving ? "opacity-40" : ""}`}
                  style={{ left: 12 + g.left, width: Math.max(6, g.w - 1), top: 22, height: ROW + 8, backgroundImage: thumb ? `url(${thumb})` : undefined }}>
                  {g.w - g.shown > 2 && <span className="absolute inset-y-0 right-0 bg-[repeating-linear-gradient(45deg,#0006_0_4px,#0000_4px_8px)]" style={{ width: g.w - g.shown }} title={t("last picture held for the voice")} />}
                  <span className="absolute bottom-0 left-0 rounded-tr bg-black/60 px-1 text-[10px] font-bold text-white">
                    {i > 0 && (p.seg.transition ?? "cut") !== "cut" ? "⟩" : ""}{i + 1}{p.photo ? " 📷" : ""}{p.seg.speed && p.seg.speed !== 1 ? ` ${p.seg.speed}×` : ""}
                  </span>
                  {i === sel && (["in", "out"] as const).filter((side) => side === "out" || !p.photo).map((side) => (
                    <span key={side} role="slider" aria-label={t(side === "in" ? "Drag to trim the start" : "Drag to trim the end")} aria-valuenow={side === "in" ? p.seg.in : p.seg.out}
                      data-i={i} data-side={side} onPointerDown={onTrimDown}
                      className={`absolute inset-y-0 grid cursor-ew-resize place-items-center bg-amber-400 [touch-action:none] ${side === "in" ? "left-0 rounded-r" : "right-0 rounded-l"}`}
                      style={{ width: HANDLE }}><span className="h-4 w-0.5 bg-ink" /></span>
                  ))}
                </div>
              )
            })}
            {dropAt !== null && <span className="absolute z-20 w-1 rounded bg-brand" style={{ left: 10 + dropAt, top: 18, height: ROW + 16 }} />}
            {/* voice */}
            {lay.pieces.filter((p) => p.voice !== "none").map((p) => (
              <button key={p.i} type="button" onClick={() => onSel(p.i)}
                className={`absolute truncate rounded px-1 text-left text-[10px] font-semibold text-white ${p.voice === "recorded" ? "bg-red-600" : "bg-sky-600"} ${p.voiceKnown ? "" : "border border-dashed border-white opacity-70"}`}
                style={{ left: 12 + (p.start + p.voiceAt) * pps, width: Math.max(4, p.vlen * pps), top: 22 + ROW + 12, height: ROW - 6 }}
                title={p.voiceKnown ? undefined : t("length estimated until the line is voiced")}>
                {p.voice === "recorded" ? "🎙" : "🗣"} {p.seg.line?.trim() ?? ""}
              </button>
            ))}
            {/* text on screen and subtitles */}
            {lay.texts.map((x, k) => (
              <button key={`t${k}`} type="button" onClick={() => { if (x.piece !== undefined) onSel(x.piece); onSeek(x.a + 0.4) }}
                className={`absolute truncate rounded px-1 text-left text-[10px] leading-3 font-semibold text-white ${x.item?.style === "title" ? "bg-orange-600" : x.item?.style === "lower" ? "bg-stone-600" : "bg-amber-500"}`}
                style={{ left: 12 + x.a * pps, width: Math.max(4, (x.b - x.a) * pps), top: 22 + ROW * 2 + 12, height: 12 }}>T {x.text}</button>
            ))}
            {lay.cues.map((x, k) => (
              <span key={`c${k}`} className={`absolute rounded ${x.kind === "said" ? "bg-emerald-500" : "bg-slate-400"}`}
                style={{ left: 12 + x.a * pps, width: Math.max(2, (x.b - x.a) * pps - 1), top: 22 + ROW * 2 + 12 + 14, height: 8 }} title={x.text} />
            ))}
            {/* music */}
            {lay.music.map((m, k) => (
              <span key={k} className={`absolute truncate rounded px-1 text-[10px] font-semibold text-white ${m.track === edit.music?.track ? "bg-violet-600/80" : "bg-fuchsia-700/80"}`}
                style={{ left: 12 + m.a * pps, width: Math.max(4, (m.b - m.a) * pps - 1), top: 22 + ROW * 3 + 12, height: ROW - 8 }}>♪ {m.track.replace(/\.[a-z0-9]+$/i, "")}</span>
            ))}
            {/* play head */}
            <span className="pointer-events-none absolute top-0 z-30 w-0.5 bg-amber-500" style={{ left: 12 + time * pps, height: 20 + ROW + 12 + ROW * 3 }} />
          </div>
        </div>
      </div>
    </section>
  )
}
