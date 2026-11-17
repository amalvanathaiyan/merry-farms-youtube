/* Where every piece, voice, text and subtitle sits in the finished video: the same rules as the laptop's builder
 * (tools/make_video.py build_body), so the editor's whole-video preview and timeline match the draft.
 *   a piece lasts (out − in) ÷ speed, or longer when its voice needs it (the last frame is held);
 *   the voice starts 0.25 s in and leaves 0.4 s after;
 *   with any transition in the video, neighbouring pieces overlap (0.6 s for a transition, one frame for a cut). */
import type { Edit, Framing, Look, Segment, TextItem } from "./types"

export const VOICE_DELAY = 0.25
export const VOICE_TAIL = 0.4
export const TRANSITION = 0.6
export const WORDS_PER_SECOND = 1.5
const FRAME = 1 / 30
const PHOTO = /\.(jpe?g|png|webp)$/i

export type VoiceUse = "recorded" | "app" | "none"
export interface Placed {
  i: number
  seg: Segment
  photo: boolean
  start: number // in the video
  len: number // on screen, including any held last frame
  shown: number // of the clip itself (before a held frame)
  overlap: number // with the piece before
  voice: VoiceUse
  vlen: number // voice length (known or estimated)
  voiceAt: number // when the voice starts, from the piece's start
  voiceKnown: boolean
}
export interface Cue { a: number; b: number; text: string; kind: "line" | "said" | "text"; item?: Required<TextItem>; piece?: number; n?: number }
export interface MusicPart { track: string; a: number; b: number }
export interface Layout { pieces: Placed[]; total: number; cues: Cue[]; texts: Cue[]; music: MusicPart[] }

export const isPhoto = (src: string) => PHOTO.test(src)
export const words = (s?: string) => (s ?? "").trim().split(/\s+/).filter(Boolean).length

export function voiceUse(seg: Segment): VoiceUse {
  const has = !!seg.rec
  const line = !!(seg.line ?? "").trim()
  if (seg.voice_src === "none") return "none"
  if (seg.voice_src === "recorded" || (seg.voice_src === undefined && has)) return has ? "recorded" : line ? "app" : "none"
  return line ? "app" : "none"
}

/** Subtitle-sized pieces of a line (as make_video.chunks): sentence by sentence, long ones cut evenly. */
export function chunks(text: string, limit: number): string[] {
  const out: string[] = []
  for (const sentence of text.trim().split(/(?<=[.!?])\s+/).filter(Boolean)) {
    const n = Math.ceil(sentence.length / limit)
    const target = sentence.length / n
    let cur = ""
    for (const wd of sentence.split(/\s+/)) {
      if (cur && cur.length + 1 + wd.length / 2 > target) { out.push(cur); cur = wd } else cur = `${cur} ${wd}`.trim()
    }
    out.push(cur)
  }
  return out
}

function spread(out: Cue[], text: string, a: number, b: number, limit: number, kind: Cue["kind"]) {
  const parts = chunks(text, limit)
  const total = parts.reduce((n, p) => n + p.length, 0) || 1
  let at = a
  for (const p of parts) {
    const end = at + ((b - a) * p.length) / total
    out.push({ a: at, b: end, text: p, kind })
    at = end
  }
}

/** voiceSeconds: known lengths of voices by piece index (recordings, voiced lines); others are estimated. */
export function layout(segs: Segment[], kind: "long" | "short", voiceSeconds: Record<number, number> = {}, edit?: Edit): Layout {
  const blended = segs.slice(1).some((s) => (s.transition ?? "cut") !== "cut")
  const pieces: Placed[] = []
  const cues: Cue[] = []
  const texts: Cue[] = []
  const limit = kind === "long" ? 42 : 26
  let t = 0
  segs.forEach((seg, i) => {
    const photo = isPhoto(seg.src)
    const speed = photo ? 1 : Math.max(0.25, Math.min(4, seg.speed || 1))
    const shown = Math.max(0, seg.out - seg.in) / speed
    const voice = voiceUse(seg)
    const known = voiceSeconds[i]
    const vlen = voice === "none" ? 0 : known ?? (voice === "app" ? words(seg.line) / WORDS_PER_SECOND : shown)
    const freeze = Math.max(0, Math.min(10, seg.freeze ?? 0))
    const voiceAt = seg.voice_at === undefined ? VOICE_DELAY : Math.max(0, Math.min(60, seg.voice_at))
    const len = Math.max(shown + freeze, vlen ? voiceAt + vlen + VOICE_TAIL : 0)
    let overlap = 0
    if (blended && i > 0) {
      const want = (seg.transition ?? "cut") !== "cut" ? TRANSITION : FRAME
      overlap = Math.max(FRAME, Math.min(want, pieces[i - 1].len / 2, len / 2))
      t -= overlap
    }
    pieces.push({ i, seg, photo, start: t, len, shown, overlap, voice, vlen, voiceAt, voiceKnown: known !== undefined })
    textItems(seg).forEach((x, n) => {
      const a = t + Math.min(x.at, Math.max(0, len - 0.5))
      texts.push({ a, b: x.dur ? Math.min(t + len, a + x.dur) : t + len, text: x.text, kind: "text", item: x, piece: i, n })
    })
    const vs = t + voiceAt
    if (vlen && (seg.line ?? "").trim()) spread(cues, seg.line!, vs, vs + vlen, limit, "line")
    const said = seg.said
    const clipOn = (seg.clip_volume ?? 1) > 0 && (edit?.mix?.original ?? 1) > 0
    if (said && !photo && clipOn) {
      for (const x of said) {
        const s = Math.max(seg.in, x.s), e = Math.min(seg.out, x.e)
        if (e - s < 0.3 || !x.ta?.trim()) continue
        const a = t + (s - seg.in) / speed, b = Math.min(t + len, t + (e - seg.in) / speed)
        if (vlen && a < vs + vlen && b > vs) continue
        spread(cues, x.ta, a, b, limit, "said")
      }
    }
    t += len
  })
  cues.sort((x, y) => x.a - y.a)
  // music: each piece's own track, none (""), or the video's; pieces in a row with the same track play it on
  const music: MusicPart[] = []
  for (const p of pieces) {
    const track = p.seg.music === undefined ? edit?.music?.track ?? "" : p.seg.music
    const last = music[music.length - 1]
    if (last && last.track === track && p.start - last.b < 0.7) last.b = Math.max(last.b, p.start + p.len)
    else music.push({ track, a: p.start, b: p.start + p.len })
  }
  return { pieces, total: Math.max(0, t), cues, texts, music: music.filter((m) => m.track) }
}

/** The piece on screen at time t (the later one during an overlap), or −1. */
export function pieceAt(l: Layout, t: number): number {
  for (let j = l.pieces.length - 1; j >= 0; j--) if (t >= l.pieces[j].start) return t < l.pieces[j].start + l.pieces[j].len ? j : -1
  return -1
}

/** A piece's texts on screen, filled in (as make_video.text_items); the older single `text` counts as one label. */
export function textItems(seg: Segment): Required<TextItem>[] {
  const items = seg.texts?.length ? seg.texts : (seg.text ?? "").trim() ? [{ text: seg.text!, style: "label" as const, pos: "top" as const }] : []
  return items.filter((x) => (x.text ?? "").trim()).map((x) => ({
    text: x.text.trim(), style: x.style ?? "label", pos: x.pos ?? "top", color: x.color ?? "white", size: x.size ?? "m",
    at: Math.max(0, x.at ?? 0.2), dur: Math.max(0, x.dur ?? 4),
  }))
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

/** The look as a CSS filter, close to the builder's (tools/make_video.py look_filter). */
export function lookCss(look?: Look): string {
  if (!look) return ""
  const b = clamp(look.bright ?? 0, -1, 1), c = clamp(look.contrast ?? 0, -1, 1), s = clamp(look.sat ?? 0, -1, 1), w = clamp(look.warm ?? 0, -1, 1)
  const parts: string[] = []
  if (b) parts.push(`brightness(${1 + b * 0.3})`)
  if (c) parts.push(`contrast(${1 + c * 0.4})`)
  if (s) parts.push(`saturate(${Math.max(0, 1 + s)})`)
  if (w > 0) parts.push(`sepia(${w * 0.3})`, `saturate(${1 + w * 0.15})`)
  if (w < 0) parts.push(`hue-rotate(${w * 12}deg)`, `saturate(${1 + w * 0.15})`)
  return parts.join(" ")
}

export const FULL: Framing = { s: 1, x: 0.5, y: 0.5 }
export const framing = (f?: Partial<Framing>): Framing => ({ s: clamp(f?.s ?? 1, 1, 3), x: clamp(f?.x ?? 0.5, 0, 1), y: clamp(f?.y ?? 0.5, 0, 1) })

/** The framing k of the way (0…1) through the piece. */
export function framingAt(zoom: Segment["zoom"], k: number): Framing | null {
  if (!zoom?.from && !zoom?.to) return null
  const a = framing(zoom.from), b = framing(zoom.to ?? zoom.from)
  return { s: a.s + (b.s - a.s) * k, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
}

/** Where the shown window's top-left corner is (0…1), kept inside the picture as the builder does. */
export function windowOf(f: Framing): { left: number; top: number; size: number } {
  const size = 1 / f.s
  return { left: clamp(f.x - size / 2, 0, 1 - size), top: clamp(f.y - size / 2, 0, 1 - size), size }
}

/** A CSS transform (with transform-origin 0 0) that shows just the framing's window. */
export function framingCss(f: Framing | null): string {
  if (!f || f.s <= 1.001) return ""
  const w = windowOf(f)
  return `scale(${f.s}) translate(${-w.left * 100}%, ${-w.top * 100}%)`
}
