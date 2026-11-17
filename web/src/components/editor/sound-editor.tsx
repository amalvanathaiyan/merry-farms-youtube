"use client"
/* The sound of one piece: the clip's own sound fading in and out, when the voice starts (earlier or later in the
 * piece; "Now" takes the play head), and the music under it: the video's music, none, or another track from the
 * library. Pieces in a row with the same track play it on; each stretch fades in and out. */
import { Clock } from "lucide-react"
import { T, useT } from "@/lib/i18n"
import { trackName, useMusic } from "@/lib/music"
import type { Placed } from "@/lib/edit-layout"
import type { Edit, Segment } from "@/lib/types"

const FADES = [0, 0.5, 1, 2, 3]

export function SoundEditor({ seg, piece, edit, now, onPatch, onShow }: {
  seg: Segment; piece?: Placed; edit: Edit; now: number | null; onPatch: (p: Partial<Segment>) => void; onShow: (at: number) => void
}) {
  const { t } = useT()
  const [tracks] = useMusic()
  const main = edit.music?.track
  const value = seg.music === undefined ? "@video" : seg.music === "" ? "@none" : seg.music
  const voiceAt = seg.voice_at ?? 0.25
  const most = piece ? Math.max(0, piece.shown + (seg.freeze ?? 0) - 0.3) : 30
  const setVoice = (v: number) => { const x = Math.round(Math.max(0, Math.min(most, v)) * 10) / 10; onPatch({ voice_at: x === 0.25 ? undefined : x }); onShow(x) }
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-cream p-2 text-sm">
      <span className="font-semibold"><T>{"Sound"}</T></span>
      {!piece?.photo && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5"><span><T>{"Clip's sound fades in"}</T></span>
            <select value={String(seg.fade_in ?? 0)} onChange={(e) => onPatch({ fade_in: Number(e.target.value) || undefined })} className="rounded-lg border border-line bg-white px-1.5 py-1">
              {FADES.map((f) => <option key={f} value={f}>{f ? `${f} s` : t("no")}</option>)}
            </select></label>
          <label className="flex items-center gap-1.5"><span><T>{"fades out"}</T></span>
            <select value={String(seg.fade_out ?? 0)} onChange={(e) => onPatch({ fade_out: Number(e.target.value) || undefined })} className="rounded-lg border border-line bg-white px-1.5 py-1">
              {FADES.map((f) => <option key={f} value={f}>{f ? `${f} s` : t("no")}</option>)}
            </select></label>
        </div>
      )}
      {piece && piece.voice !== "none" && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span><T>{"Voice starts at"}</T></span>
          <input type="range" min={0} max={most} step={0.1} value={Math.min(voiceAt, most)} onChange={(e) => setVoice(Number(e.target.value))} className="min-w-24 flex-1" aria-label={t("Voice starts at")} />
          <span className="w-12 text-right tabular-nums">{voiceAt.toFixed(1)} s</span>
          {now !== null && (
            <button type="button" onClick={() => setVoice(now)} className="flex items-center gap-1 rounded-lg border border-line bg-white px-1.5 py-1 text-xs font-semibold">
              <Clock className="size-3.5" aria-hidden /><T>{"Now"}</T></button>
          )}
        </div>
      )}
      <label className="flex flex-wrap items-center gap-1.5">
        <span><T>{"Music under this piece"}</T></span>
        <select value={value} onChange={(e) => onPatch({ music: e.target.value === "@video" ? undefined : e.target.value === "@none" ? "" : e.target.value })}
          className="min-w-0 flex-1 rounded-lg border border-line bg-white px-1.5 py-1">
          <option value="@video">{main ? `${t("The video's music")}: ${trackName(main)}` : t("The video's music (none chosen)")}</option>
          <option value="@none">{t("No music here")}</option>
          {tracks.filter((x) => x !== main).map((x) => <option key={x} value={x}>{trackName(x)}</option>)}
        </select>
      </label>
    </div>
  )
}
