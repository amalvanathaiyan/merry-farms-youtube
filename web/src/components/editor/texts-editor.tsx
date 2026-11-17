"use client"
/* Texts on screen for one piece: as many as wanted, each with its words, style (label, title, name strap, plain),
 * place (top, middle, bottom), colour, size, and when it shows (from N seconds into the piece, for how long). "Now"
 * takes the play head's place; changing a text shows that moment in the whole-video player. */
import { Clock, Plus, Trash2 } from "lucide-react"
import { textItems } from "@/lib/edit-layout"
import { T, useT } from "@/lib/i18n"
import type { Segment, TextItem } from "@/lib/types"

const STYLES: [NonNullable<TextItem["style"]>, string][] = [["label", "Label"], ["title", "Title"], ["lower", "Name strap"], ["plain", "Plain"]]
const PLACES: [NonNullable<TextItem["pos"]>, string][] = [["top", "Top"], ["middle", "Middle"], ["bottom", "Bottom"]]
const LENGTHS = [2, 3, 4, 6, 8, 0]

export function TextsEditor({ seg, pieceLen, now, onPatch, onShow }: {
  seg: Segment; pieceLen: number; now: number | null; onPatch: (p: Partial<Segment>) => void; onShow: (at: number) => void
}) {
  const { t } = useT()
  // the older single text becomes the first item the moment anything is changed
  const items: TextItem[] = seg.texts ?? textItems(seg).map((x) => ({ text: x.text, style: x.style, pos: x.pos }))
  const save = (next: TextItem[]) => onPatch({ texts: next, text: undefined })
  const edit = (i: number, p: Partial<TextItem>) => {
    save(items.map((x, j) => (j === i ? { ...x, ...p } : x)))
    if (p.at !== undefined || p.style || p.pos || p.size || p.color) onShow((p.at ?? items[i].at ?? 0.2) + 0.4)
  }
  const chip = (on: boolean) => `min-h-8 rounded-lg border-2 px-2 text-xs font-semibold ${on ? "border-brand bg-brand text-white" : "border-line bg-white"}`
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-cream p-2">
      <span className="text-sm font-semibold"><T>{"Texts on screen"}</T></span>
      {items.map((x, i) => {
        const style = x.style ?? "label"
        return (
          <div key={i} className="flex flex-col gap-1.5 rounded-lg border border-line bg-white p-2">
            <div className="flex items-start gap-1">
              <textarea rows={1} lang="ta" value={x.text} placeholder="e.g. நாள் 10" onChange={(e) => edit(i, { text: e.target.value })}
                onFocus={() => onShow((x.at ?? 0.2) + 0.4)} className="min-w-0 flex-1 rounded-lg border border-line px-2 py-1" />
              <button type="button" onClick={() => save(items.filter((_, j) => j !== i))} aria-label={t("Remove")} title={t("Remove")}
                className="grid size-9 shrink-0 place-items-center rounded-lg"><Trash2 className="size-4 text-red-700" aria-hidden /></button>
            </div>
            <div className="flex flex-wrap gap-1">
              {STYLES.map(([v, l]) => <button key={v} type="button" aria-pressed={style === v} onClick={() => edit(i, { style: v })} className={chip(style === v)}>{t(l)}</button>)}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {style !== "lower" && PLACES.map(([v, l]) => <button key={v} type="button" aria-pressed={(x.pos ?? "top") === v} onClick={() => edit(i, { pos: v })} className={chip((x.pos ?? "top") === v)}>{t(l)}</button>)}
              <span className="mx-1 h-5 w-px bg-line" />
              {(["white", "yellow"] as const).map((c) => (
                <button key={c} type="button" aria-pressed={(x.color ?? "white") === c} onClick={() => edit(i, { color: c })} aria-label={t(c === "white" ? "White" : "Yellow")}
                  className={`size-8 rounded-full border-2 ${(x.color ?? "white") === c ? "border-brand ring-2 ring-brand/40" : "border-line"}`} style={{ background: c === "white" ? "#fff" : "#FFD700" }} />
              ))}
              <span className="mx-1 h-5 w-px bg-line" />
              {(["s", "m", "l"] as const).map((z) => <button key={z} type="button" aria-pressed={(x.size ?? "m") === z} onClick={() => edit(i, { size: z })} className={chip((x.size ?? "m") === z)}>{z.toUpperCase()}</button>)}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-muted"><T>{"Shows from"}</T></span>
              <input type="number" min={0} max={Math.max(0, pieceLen - 0.5)} step={0.1} value={x.at ?? 0.2}
                onChange={(e) => edit(i, { at: Math.max(0, Number(e.target.value) || 0) })} className="w-16 rounded-lg border border-line px-1.5 py-1" />
              <span className="text-muted">s</span>
              {now !== null && (
                <button type="button" onClick={() => edit(i, { at: Math.round(Math.max(0, Math.min(pieceLen - 0.5, now)) * 10) / 10 })}
                  className="flex items-center gap-1 rounded-lg border border-line px-1.5 py-1 font-semibold"><Clock className="size-3.5" aria-hidden /><T>{"Now"}</T></button>
              )}
              <span className="text-muted"><T>{"for"}</T></span>
              <select value={String(x.dur ?? 4)} onChange={(e) => edit(i, { dur: Number(e.target.value) })} className="rounded-lg border border-line bg-white px-1.5 py-1">
                {LENGTHS.map((d) => <option key={d} value={d}>{d ? `${d} s` : t("the whole piece")}</option>)}
              </select>
            </div>
          </div>
        )
      })}
      <button type="button" onClick={() => {
        const at = now !== null ? Math.round(Math.max(0, Math.min(pieceLen - 0.5, now)) * 10) / 10 : 0.2
        save([...items, { text: "", style: items.length ? "plain" : "label", pos: items.length ? "bottom" : "top", at, dur: 4 }])
      }} className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-line bg-white text-sm font-semibold">
        <Plus className="size-4" aria-hidden /> <T>{"Add a text"}</T>
      </button>
    </div>
  )
}
