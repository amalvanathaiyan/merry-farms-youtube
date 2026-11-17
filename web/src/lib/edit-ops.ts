/* Editing operations on a list of pieces, kept apart from the screen so they can be checked on their own.
 * Times given as `local` are seconds into the piece as it shows in the video (so speed is accounted for). */
import type { Segment, TextItem } from "./types"
import { isPhoto, textItems } from "./edit-layout"

const frame = (n: number) => Math.round(n * 30) / 30
const speedOf = (s: Segment) => (isPhoto(s.src) ? 1 : Math.max(0.25, Math.min(4, s.speed || 1)))
/** The clip's own time at `local` seconds into the piece. */
export const clipTime = (s: Segment, local: number) => frame(s.in + Math.max(0, local) * speedOf(s))

/** Two pieces from one, cut at `local`. The voice line, its recording and the start's texts stay with the first;
 * later texts move to the second (their times kept on screen); the second starts with a plain cut. */
export function splitAt(segs: Segment[], i: number, local: number): Segment[] | null {
  const s = segs[i]
  if (!s) return null
  const cut = clipTime(s, local)
  if (cut <= s.in + 0.3 || cut >= s.out - 0.3) return null
  const items: TextItem[] = s.texts ?? textItems(s).map((x) => ({ text: x.text, style: x.style, pos: x.pos }))
  const first: Segment = { ...s, out: cut, text: undefined, texts: items.filter((x) => (x.at ?? 0.2) < local), freeze: undefined, fade_out: undefined }
  const second: Segment = {
    ...s, in: cut, line: "", rec: undefined, voice_src: undefined, voice_at: undefined, line_en: undefined, line_en_from: undefined,
    text: undefined, texts: items.filter((x) => (x.at ?? 0.2) >= local).map((x) => ({ ...x, at: frame((x.at ?? 0.2) - local) })),
    transition: "cut", fade_in: undefined, zoom: s.zoom?.to ? undefined : s.zoom,
  }
  for (const x of [first, second]) if (!x.texts?.length) delete x.texts
  return [...segs.slice(0, i), first, second, ...segs.slice(i + 1)]
}

/** Slow motion for `secs` seconds of the clip around `local`: the piece is cut in up to three, the middle at `speed`. */
export function slowMoAt(segs: Segment[], i: number, local: number, secs = 2, speed = 0.5): Segment[] | null {
  const s = segs[i]
  if (!s || isPhoto(s.src)) return null
  const at = clipTime(s, local)
  const a = Math.max(s.in, frame(at - secs / 2)), b = Math.min(s.out, frame(at + secs / 2))
  if (b - a < 0.5) return null
  const parts: Segment[] = []
  if (a - s.in >= 0.3) parts.push({ ...s, out: a, fade_out: undefined, freeze: undefined })
  parts.push({ ...s, in: a, out: b, speed, ...(parts.length ? { line: "", rec: undefined, voice_src: undefined, voice_at: undefined, texts: undefined, text: undefined, transition: "cut" as const, fade_in: undefined } : {}) })
  if (s.out - b >= 0.3) parts.push({ ...s, in: b, line: "", rec: undefined, voice_src: undefined, voice_at: undefined, texts: undefined, text: undefined, transition: "cut", fade_in: undefined })
  if (parts.length > 1) parts[parts.length - 1] = { ...parts[parts.length - 1], freeze: s.freeze, fade_out: s.fade_out }
  return [...segs.slice(0, i), ...parts, ...segs.slice(i + 1)]
}

/** The style of a piece: what can be copied onto other pieces (not its clip, words or framing). */
export const STYLE_KEYS = ["look", "transition", "speed", "clip_volume", "fade_in", "fade_out", "music", "frame"] as const
export type Style = Partial<Pick<Segment, (typeof STYLE_KEYS)[number]>>
export function styleOf(s: Segment): Style {
  const out: Style = {}
  for (const k of STYLE_KEYS) if (s[k] !== undefined) (out as Record<string, unknown>)[k] = structuredClone(s[k])
  return out
}
/** The style put on a piece: every style setting replaced (a setting the style lacks goes back to its default). */
export function withStyle(s: Segment, style: Style): Segment {
  const out: Segment = { ...s }
  for (const k of STYLE_KEYS) delete out[k]
  Object.assign(out, structuredClone(style))
  if (isPhoto(s.src)) delete out.speed
  return out
}

export function removeMany(segs: Segment[], picked: Set<number>): Segment[] {
  return segs.filter((_, i) => !picked.has(i))
}
export function patchMany(segs: Segment[], picked: Set<number>, fn: (s: Segment) => Segment): Segment[] {
  return segs.map((s, i) => (picked.has(i) ? fn(s) : s))
}
/** Trim the piece at the play head: "start" drops what is before it, "end" what is after. */
export function trimTo(segs: Segment[], i: number, local: number, side: "start" | "end"): Segment[] | null {
  const s = segs[i]
  if (!s) return null
  const at = clipTime(s, local)
  if (side === "start" ? at > s.out - 0.3 : at < s.in + 0.3) return null
  return segs.map((x, j) => (j === i ? (side === "start" ? { ...x, in: at } : { ...x, out: at }) : x))
}
