/* Where every piece, voice, text and subtitle sits in the finished video: the same rules as the laptop's builder
 * (tools/make_video.py build_body), so the editor's whole-video preview and timeline match the draft.
 *   a piece lasts (out − in) ÷ speed, or longer when its voice needs it (the last frame is held);
 *   the voice starts 0.25 s in and leaves 0.4 s after;
 *   with any transition in the video, neighbouring pieces overlap (0.6 s for a transition, one frame for a cut). */
import type { Edit, Segment, TextItem } from "./types"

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
  voiceKnown: boolean
}
export interface Cue { a: number; b: number; text: string; kind: "line" | "said" | "text"; item?: Required<TextItem>; piece?: number; n?: number }
export interface Layout { pieces: Placed[]; total: number; cues: Cue[]; texts: Cue[] }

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
    const len = vlen ? Math.max(shown, VOICE_DELAY + vlen + VOICE_TAIL) : shown
    let overlap = 0
    if (blended && i > 0) {
      const want = (seg.transition ?? "cut") !== "cut" ? TRANSITION : FRAME
      overlap = Math.max(FRAME, Math.min(want, pieces[i - 1].len / 2, len / 2))
      t -= overlap
    }
    pieces.push({ i, seg, photo, start: t, len, shown, overlap, voice, vlen, voiceKnown: known !== undefined })
    textItems(seg).forEach((x, n) => {
      const a = t + Math.min(x.at, Math.max(0, len - 0.5))
      texts.push({ a, b: x.dur ? Math.min(t + len, a + x.dur) : t + len, text: x.text, kind: "text", item: x, piece: i, n })
    })
    const vs = t + VOICE_DELAY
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
  return { pieces, total: Math.max(0, t), cues, texts }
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
