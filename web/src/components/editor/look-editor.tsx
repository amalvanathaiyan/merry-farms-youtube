"use client"
/* The look of one piece: colour (ready-made looks, then brightness, contrast, colour and warmth), framing (zoom in and
 * choose what is shown by dragging the frame; or a slow zoom and pan from a start framing to an end framing), and how
 * long the last picture is held. "Use on every piece" copies the colour to the whole video. */
import { Copy, RotateCcw } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { useLink } from "@/lib/app-context"
import { FULL, framing, lookCss, windowOf } from "@/lib/edit-layout"
import { T, useT } from "@/lib/i18n"
import type { ClipInfo, Framing, Look, Segment } from "@/lib/types"

export const PRESETS: [string, string, Look][] = [
  ["none", "Natural", {}],
  ["vivid", "Vivid", { sat: 0.35, contrast: 0.25 }],
  ["warm", "Warm", { warm: 0.5, sat: 0.1 }],
  ["cool", "Cool", { warm: -0.5 }],
  ["bright", "Brighter", { bright: 0.35, contrast: 0.1 }],
  ["soft", "Soft", { contrast: -0.3, bright: 0.1, sat: -0.15 }],
  ["bw", "Black and white", { sat: -1, contrast: 0.2 }],
]
const SLIDERS: [keyof Look, string][] = [["bright", "Brightness"], ["contrast", "Contrast"], ["sat", "Colour"], ["warm", "Warmth"]]

export function LookEditor({ seg, kind, clip, onPatch, onAll, onShow }: {
  seg: Segment; kind: "long" | "short"; clip?: ClipInfo; onPatch: (p: Partial<Segment>) => void; onAll: (look: Look | undefined) => void
  onShow: (k: number) => void
}) {
  const { t } = useT()
  const link = useLink()
  const [thumb, setThumb] = useState<{ name: string; url: string } | null>(null)
  useEffect(() => {
    const name = clip?.thumb
    if (name) link.fileUrl(name).then((url) => setThumb({ name, url })).catch(() => {})
  }, [clip?.thumb, link])
  const look = seg.look ?? {}
  const preset = look.preset ?? (Object.keys(look).length ? "custom" : "none")
  const moving = !!seg.zoom?.to
  const [end, setEnd] = useState(false) // editing the end framing (when it moves)
  const editingEnd = moving && end
  const f = framing(editingEnd ? seg.zoom?.to : seg.zoom?.from)
  const setFraming = (next: Framing) => {
    const z = { ...(seg.zoom ?? {}) }
    if (editingEnd) z.to = next
    else z.from = next
    const still = !z.to && (!z.from || z.from.s <= 1.001)
    onPatch({ zoom: still ? undefined : z })
    onShow(editingEnd ? 0.98 : 0.02)
  }
  const box = useRef<HTMLDivElement>(null)
  const drag = (e: React.PointerEvent) => {
    const el = box.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setFraming({ ...f, x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) })
  }
  const w = windowOf(f)
  const fitCover = kind === "short" ? clip?.orientation === "portrait" || seg.frame === "fill" : clip?.orientation !== "portrait"
  const chip = (on: boolean) => `min-h-9 rounded-lg border-2 px-2.5 text-xs font-semibold ${on ? "border-brand bg-brand text-white" : "border-line bg-white"}`

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-cream p-2">
      <span className="text-sm font-semibold"><T>{"Look"}</T></span>
      <div className="flex flex-wrap gap-1">
        {PRESETS.map(([id, label, values]) => (
          <button key={id} type="button" aria-pressed={preset === id} className={chip(preset === id)}
            onClick={() => onPatch({ look: id === "none" ? undefined : { ...values, preset: id } })}>{t(label)}</button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {SLIDERS.map(([key, label]) => (
          <label key={key} className="flex items-center gap-2 text-xs">
            <span className="w-20 shrink-0 font-semibold">{t(label)}</span>
            <input type="range" min={-1} max={1} step={0.05} value={Number(look[key] ?? 0)} className="min-w-0 flex-1"
              onChange={(e) => { const v = Number(e.target.value); const next = { ...look, preset: undefined, [key]: v || undefined }; onPatch({ look: Object.values(next).some((x) => x) ? next : undefined }) }} />
            <span className="w-8 text-right tabular-nums text-muted">{Math.round(Number(look[key] ?? 0) * 100)}</span>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => onPatch({ look: undefined })} className="flex min-h-9 items-center gap-1 rounded-lg border border-line bg-white px-2 text-xs font-semibold">
          <RotateCcw className="size-3.5" aria-hidden /><T>{"Natural colour"}</T></button>
        <button type="button" onClick={() => onAll(seg.look)} className="flex min-h-9 items-center gap-1 rounded-lg border border-line bg-white px-2 text-xs font-semibold">
          <Copy className="size-3.5" aria-hidden /><T>{"Use this colour on every piece"}</T></button>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold"><T>{"Framing"}</T> <span className="font-normal text-muted"><T>{"(drag the frame; zoom with the slider)"}</T></span></span>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" className="size-5" checked={moving} onChange={(e) => {
            if (e.target.checked) { onPatch({ zoom: { from: seg.zoom?.from ?? FULL, to: { ...f, s: Math.max(1.4, f.s) } } }); setEnd(true); onShow(0.98) }
            else { onPatch({ zoom: seg.zoom?.from && seg.zoom.from.s > 1.001 ? { from: seg.zoom.from } : undefined }); setEnd(false) }
          }} />
          <span className="font-semibold"><T>{"Slow zoom and pan during the piece"}</T></span>
        </label>
        {moving && (
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-white p-1">
            {[false, true].map((x) => (
              <button key={String(x)} type="button" onClick={() => { setEnd(x); onShow(x ? 0.98 : 0.02) }}
                className={`rounded-lg py-1.5 text-xs font-semibold ${end === x ? "bg-ink text-white" : "text-muted"}`}>{t(x ? "At the end" : "At the start")}</button>
            ))}
          </div>
        )}
        <div ref={box} onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag(e) }}
          onPointerMove={(e) => { if (e.buttons) drag(e) }}
          className={`relative mx-auto cursor-move touch-none overflow-hidden rounded-lg bg-black ${kind === "short" ? "aspect-[9/16] h-56" : "aspect-video w-full max-w-sm"}`}>
          {thumb?.name === clip?.thumb && thumb?.url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumb.url} alt="" className={`size-full ${fitCover ? "object-cover" : "object-contain"}`} style={{ filter: lookCss(seg.look) || undefined }} draggable={false} />
          )}
          <span className="pointer-events-none absolute border-2 border-amber-400 shadow-[0_0_0_999px_rgba(0,0,0,0.45)]"
            style={{ left: `${w.left * 100}%`, top: `${w.top * 100}%`, width: `${w.size * 100}%`, height: `${w.size * 100}%` }} />
        </div>
        <label className="flex items-center gap-2 text-xs">
          <span className="w-20 shrink-0 font-semibold"><T>{"Zoom"}</T></span>
          <input type="range" min={1} max={3} step={0.05} value={f.s} onChange={(e) => setFraming({ ...f, s: Number(e.target.value) })} className="min-w-0 flex-1" />
          <span className="w-10 text-right tabular-nums text-muted">{f.s.toFixed(2)}×</span>
        </label>
        {(seg.zoom?.from || seg.zoom?.to) && (
          <button type="button" onClick={() => { onPatch({ zoom: undefined }); setEnd(false) }} className="self-start text-xs font-semibold text-brand underline"><T>{"Show the whole picture again"}</T></button>
        )}
      </div>

      <label className="flex items-center gap-2 text-sm">
        <span className="font-semibold"><T>{"Hold the last picture"}</T></span>
        <select value={String(seg.freeze ?? 0)} onChange={(e) => onPatch({ freeze: Number(e.target.value) || undefined })}
          className="rounded-lg border border-line bg-white px-2 py-1">
          {[0, 0.5, 1, 2, 3, 5].map((s) => <option key={s} value={s}>{s ? `${s} s` : t("no")}</option>)}
        </select>
      </label>
    </div>
  )
}
