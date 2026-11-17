"use client"
/* Editing at the play head (whole video): split, slow motion, copy, remove; copy and paste a piece's style, saved
 * styles by name; and, with several pieces selected, changes to all of them at once. Keys on a computer:
 * S split · M slow motion · Delete remove · Ctrl+D copy · Ctrl+Shift+C / V copy / paste style ·
 * [ ] trim to the play head · ← → one second · , . one frame · ↑ ↓ previous / next piece. */
import { ClipboardPaste, Copy, Palette, Scissors, Snail, SquareDashedMousePointer, Trash2, X } from "lucide-react"
import { useState } from "react"
import { T, useT } from "@/lib/i18n"
import { trackName, useMusic } from "@/lib/music"
import type { Style } from "@/lib/edit-ops"

export interface SavedStyle { name: string; style: Style }

export function EditBar({ picked, selecting, canPaste, styles, onSelecting, onClear, onSplit, onSlow, onDuplicate, onRemove,
  onCopyStyle, onPasteStyle, onSaveStyle, onApplyStyle, onDeleteStyle, onBulk }: {
  picked: number; selecting: boolean; canPaste: boolean; styles: SavedStyle[]
  onSelecting: (on: boolean) => void; onClear: () => void
  onSplit: () => void; onSlow: () => void; onDuplicate: () => void; onRemove: () => void
  onCopyStyle: () => void; onPasteStyle: () => void; onSaveStyle: (name: string) => void; onApplyStyle: (s: SavedStyle) => void
  onDeleteStyle: (name: string) => void; onBulk: (patch: Record<string, unknown>) => void
}) {
  const { t } = useT()
  const [tracks] = useMusic()
  const [naming, setNaming] = useState<string | null>(null)
  const btn = "flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-line bg-white px-2.5 text-sm font-semibold disabled:opacity-40"
  const many = picked > 1
  const select = (label: string, value: string, options: [string, string][], on: (v: string) => void) => (
    <label className="flex items-center gap-1 text-xs font-semibold">
      <span>{label}</span>
      <select value={value} onChange={(e) => { if (e.target.value !== "") on(e.target.value) }} className="rounded-lg border border-line bg-white px-1.5 py-1.5">
        <option value="">…</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  )
  return (
    <section className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-white p-2" aria-label={t("Edit")}>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={onSplit} className={btn} title="S"><Scissors className="size-4" aria-hidden /><T>{"Split here"}</T></button>
        <button type="button" onClick={onSlow} className={btn} title="M"><Snail className="size-4" aria-hidden /><T>{"Slow motion here"}</T></button>
        <button type="button" onClick={onDuplicate} className={btn} title="Ctrl+D"><Copy className="size-4" aria-hidden /><T>{"Copy piece"}</T></button>
        <button type="button" onClick={onRemove} className={btn} title="Delete"><Trash2 className="size-4 text-red-700" aria-hidden />{many ? t("Remove {n}", { n: picked }) : t("Remove")}</button>
        <button type="button" aria-pressed={selecting} onClick={() => onSelecting(!selecting)} className={`${btn} ${selecting ? "border-sky-600 bg-sky-50" : ""}`}>
          <SquareDashedMousePointer className="size-4" aria-hidden /><T>{"Select several"}</T></button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={onCopyStyle} className={btn} title="Ctrl+Shift+C"><Palette className="size-4" aria-hidden /><T>{"Copy style"}</T></button>
        <button type="button" disabled={!canPaste} onClick={onPasteStyle} className={btn} title="Ctrl+Shift+V">
          <ClipboardPaste className="size-4" aria-hidden />{many ? t("Paste style on {n}", { n: picked }) : t("Paste style")}</button>
        {styles.length > 0 && (
          <label className="flex items-center gap-1 text-sm font-semibold">
            <select value="" onChange={(e) => { const s = styles.find((x) => x.name === e.target.value); if (s) onApplyStyle(s) }}
              className="min-h-10 rounded-xl border-2 border-line bg-white px-2">
              <option value="">{t("Saved styles…")}</option>
              {styles.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
            </select>
          </label>
        )}
        {naming === null
          ? <button type="button" onClick={() => setNaming("")} className="text-sm font-semibold text-brand underline"><T>{"Save this piece's style"}</T></button>
          : (
            <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); if (naming.trim()) { onSaveStyle(naming.trim()); setNaming(null) } }}>
              <input autoFocus value={naming} onChange={(e) => setNaming(e.target.value)} placeholder={t("Name, e.g. Morning warm")}
                className="w-40 rounded-lg border border-line px-2 py-1.5 text-sm" />
              <button type="submit" className="rounded-lg bg-brand px-2.5 py-1.5 text-sm font-semibold text-white"><T>{"Save"}</T></button>
              <button type="button" onClick={() => setNaming(null)} aria-label={t("Cancel")} className="p-1"><X className="size-4" aria-hidden /></button>
            </form>
          )}
      </div>
      {styles.length > 0 && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer"><T>{"Manage saved styles"}</T></summary>
          <ul className="mt-1 flex flex-wrap gap-1">
            {styles.map((s) => (
              <li key={s.name} className="flex items-center gap-1 rounded-lg border border-line px-2 py-0.5">{s.name}
                <button type="button" onClick={() => onDeleteStyle(s.name)} aria-label={`${t("Remove")} ${s.name}`}><X className="size-3.5" aria-hidden /></button></li>
            ))}
          </ul>
        </details>
      )}
      {many && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-sky-50 p-2">
          <b className="text-sm">{t("{n} pieces selected", { n: picked })}</b>
          {select(t("Starts with"), "", [["cut", t("Cut")], ["fade", t("Crossfade")], ["black", t("Through black")], ["slide", t("Slide")]], (v) => onBulk({ transition: v }))}
          {select(t("Speed"), "", [["0.5", "0.5×"], ["1", t("normal")], ["1.5", "1.5×"], ["2", "2×"], ["3", "3×"]], (v) => onBulk({ speed: Number(v) === 1 ? undefined : Number(v) }))}
          {select(t("Clip's own sound"), "", [["0", t("off")], ["0.25", "25%"], ["0.5", "50%"], ["1", t("full")]], (v) => onBulk({ clip_volume: Number(v) }))}
          {select(t("Music"), "", [["@video", t("The video's music")], ["@none", t("No music here")], ...tracks.map((x) => [x, trackName(x)] as [string, string])],
            (v) => onBulk({ music: v === "@video" ? undefined : v === "@none" ? "" : v }))}
          {select(t("Look"), "", [["none", t("Natural")], ["vivid", t("Vivid")], ["warm", t("Warm")], ["cool", t("Cool")], ["bw", t("Black and white")]], (v) => onBulk({ look: v }))}
          <button type="button" onClick={onClear} className="ml-auto text-sm font-semibold text-brand underline"><T>{"Clear the selection"}</T></button>
        </div>
      )}
      <p className="hidden text-xs text-muted lg:block"><T>{"Keys: S split · M slow motion · Delete remove · Ctrl+D copy · Ctrl+Shift+C / V copy / paste style · [ ] trim to the play head · ← → one second · , . one frame · ↑ ↓ previous / next piece · Ctrl or Shift + click: select several"}</T></p>
    </section>
  )
}
